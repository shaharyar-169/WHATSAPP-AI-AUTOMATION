/**
 * Tenant-scoped Sales reporting and analytics service.
 * All queries execute against the validated tenant database pool (`db`).
 */

const TREND_TRUNC_ALLOWLIST = {
  day: 'day',
  week: 'week',
  month: 'month',
  year: 'year',
};

const BREAKDOWN_GROUP_ALLOWLIST = {
  category: {
    labelExpr: 'cat.category_name',
    codeExpr: 'cat.category_slug',
  },
  brand: {
    labelExpr: "COALESCE(NULLIF(pr.brand, ''), 'Unspecified')",
    codeExpr: "COALESCE(NULLIF(pr.brand, ''), 'unspecified')",
  },
  model: {
    labelExpr: "COALESCE(NULLIF(pr.model_number, ''), pr.product_name)",
    codeExpr: 'pr.product_code',
  },
  product: {
    labelExpr: 'pr.product_name',
    codeExpr: 'pr.product_code',
  },
};

const UNSUPPORTED_DIMENSIONS = new Set(['subcategory', 'company', 'salesman', 'branch']);

function clampLimit(limit, defaultVal = 10, maxVal = 50) {
  const parsed = Number.parseInt(limit, 10);
  if (!Number.isFinite(parsed)) return defaultVal;
  return Math.min(Math.max(parsed, 1), maxVal);
}

function clampOffset(offset) {
  const parsed = Number.parseInt(offset, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function buildDateFilter(alias, dateFrom, dateTo, params) {
  const clauses = [];
  if (dateFrom) {
    params.push(dateFrom);
    clauses.push(`${alias}.sale_date >= $${params.length}::date`);
  }
  if (dateTo) {
    params.push(dateTo);
    clauses.push(`${alias}.sale_date <= $${params.length}::date`);
  }
  return clauses.length ? ` AND ${clauses.join(' AND ')}` : '';
}

export async function getSalesSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);

  const completedRes = await db.query(
    `
    WITH item_agg AS (
      SELECT
        si.sale_id,
        SUM(si.quantity)::int AS qty,
        SUM((si.quantity * si.unit_price) - si.discount_amount) AS items_subtotal,
        SUM(si.discount_amount) AS item_discounts
      FROM sale_items si
      GROUP BY si.sale_id
    )
    SELECT
      COUNT(s.id)::int AS invoice_count,
      COALESCE(SUM(ia.qty), 0)::int AS total_quantity,
      ROUND(COALESCE(SUM(ia.items_subtotal + s.tax_amount - s.discount_amount), 0), 2)::float8 AS gross_sales,
      ROUND(COALESCE(SUM(s.discount_amount + COALESCE(ia.item_discounts, 0)), 0), 2)::float8 AS total_discounts,
      ROUND(COALESCE(AVG(ia.items_subtotal + s.tax_amount - s.discount_amount), 0), 2)::float8 AS average_invoice_value
    FROM sales s
    LEFT JOIN item_agg ia ON ia.sale_id = s.id
    WHERE s.status = 'completed' ${dateFilter}
    `,
    params
  );

  const returnParams = [];
  const returnDateFilter = buildDateFilter('s', date_from, date_to, returnParams);
  const returnsRes = await db.query(
    `
    WITH item_agg AS (
      SELECT
        si.sale_id,
        SUM(si.quantity)::int AS qty,
        SUM((si.quantity * si.unit_price) - si.discount_amount) AS items_subtotal
      FROM sale_items si
      GROUP BY si.sale_id
    )
    SELECT
      COUNT(s.id)::int AS return_invoice_count,
      COALESCE(SUM(ia.qty), 0)::int AS returned_quantity,
      ROUND(COALESCE(SUM(ia.items_subtotal + s.tax_amount - s.discount_amount), 0), 2)::float8 AS total_returns
    FROM sales s
    LEFT JOIN item_agg ia ON ia.sale_id = s.id
    WHERE s.status = 'returned' ${returnDateFilter}
    `,
    returnParams
  );

  const c = completedRes.rows[0];
  const r = returnsRes.rows[0];
  const netSales = Number((c.gross_sales - r.total_returns).toFixed(2));

  return {
    success: true,
    type: 'sales_summary',
    data: {
      total_sales: c.gross_sales,
      invoice_count: c.invoice_count,
      total_quantity: c.total_quantity,
      average_invoice_value: c.average_invoice_value,
      total_discounts: c.total_discounts,
      total_returns: r.total_returns,
      return_invoice_count: r.return_invoice_count,
      net_sales: netSales,
      currency: 'PKR',
    },
  };
}

export async function getSalesByDateRange(db, { date_from, date_to, group_by } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);

  if (group_by && TREND_TRUNC_ALLOWLIST[group_by]) {
    const unit = TREND_TRUNC_ALLOWLIST[group_by];
    const res = await db.query(
      `
      WITH sale_totals AS (
        SELECT
          s.id,
          s.sale_date,
          COALESCE(SUM(si.quantity), 0)::int AS qty,
          COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0) + s.tax_amount - s.discount_amount AS total
        FROM sales s
        LEFT JOIN sale_items si ON si.sale_id = s.id
        WHERE s.status = 'completed' ${dateFilter}
        GROUP BY s.id, s.sale_date, s.tax_amount, s.discount_amount
      )
      SELECT
        TO_CHAR(DATE_TRUNC('${unit}', sale_date), 'YYYY-MM-DD') AS period_start,
        COUNT(*)::int AS invoice_count,
        COALESCE(SUM(qty), 0)::int AS sold_quantity,
        ROUND(COALESCE(SUM(total), 0), 2)::float8 AS total_sales
      FROM sale_totals
      GROUP BY DATE_TRUNC('${unit}', sale_date)
      ORDER BY DATE_TRUNC('${unit}', sale_date) ASC
      `,
      params
    );

    return {
      success: true,
      type: 'sales_by_date_range',
      group_by: unit,
      currency: 'PKR',
      data: res.rows,
    };
  }

  return getSalesSummary(db, { date_from, date_to });
}

export async function getDailySalesSummary(db, { date } = {}) {
  const targetDate = date || new Date().toISOString().slice(0, 10);
  const summary = await getSalesSummary(db, { date_from: targetDate, date_to: targetDate });

  const payRes = await db.query(
    `
    SELECT
      p.payment_method,
      COUNT(DISTINCT p.id)::int AS transaction_count,
      ROUND(COALESCE(SUM(pa.allocated_amount), 0), 2)::float8 AS collected_amount
    FROM payments p
    JOIN payment_allocations pa ON pa.payment_id = p.id
    WHERE p.payment_direction = 'inbound'
      AND pa.sale_id IS NOT NULL
      AND p.payment_date = $1::date
    GROUP BY p.payment_method
    ORDER BY collected_amount DESC
    `,
    [targetDate]
  );

  return {
    success: true,
    type: 'daily_sales_summary',
    date: targetDate,
    data: {
      ...summary.data,
      payments_by_method: payRes.rows,
    },
  };
}

export async function getMonthlySalesSummary(db, { month, year } = {}) {
  const now = new Date();
  const targetYear = Number.parseInt(year, 10) || now.getUTCFullYear();
  const targetMonth = Number.parseInt(month, 10) || now.getUTCMonth() + 1;
  const start = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const end = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const summary = await getSalesSummary(db, { date_from: start, date_to: end });
  return {
    success: true,
    type: 'monthly_sales_summary',
    month: targetMonth,
    year: targetYear,
    data: summary.data,
  };
}

export async function getYearlySalesSummary(db, { year, include_monthly_breakdown = true } = {}) {
  const targetYear = Number.parseInt(year, 10) || new Date().getUTCFullYear();
  const start = `${targetYear}-01-01`;
  const end = `${targetYear}-12-31`;

  const summary = await getSalesSummary(db, { date_from: start, date_to: end });
  let monthly_breakdown = [];

  if (include_monthly_breakdown) {
    const trend = await getSalesByDateRange(db, {
      date_from: start,
      date_to: end,
      group_by: 'month',
    });
    monthly_breakdown = trend.data || [];
  }

  return {
    success: true,
    type: 'yearly_sales_summary',
    year: targetYear,
    data: {
      ...summary.data,
      monthly_breakdown,
    },
  };
}

export async function compareSalesPeriods(
  db,
  { period1_from, period1_to, period2_from, period2_to }
) {
  const [p1, p2] = await Promise.all([
    getSalesSummary(db, { date_from: period1_from, date_to: period1_to }),
    getSalesSummary(db, { date_from: period2_from, date_to: period2_to }),
  ]);

  const currentSales = p1.data.total_sales;
  const previousSales = p2.data.total_sales;
  const amountDifference = Number((currentSales - previousSales).toFixed(2));
  const percentageChange =
    previousSales === 0
      ? currentSales === 0
        ? 0
        : null
      : Number((((currentSales - previousSales) / previousSales) * 100).toFixed(2));

  return {
    success: true,
    type: 'compare_sales_periods',
    currency: 'PKR',
    data: {
      period_1: { from: period1_from, to: period1_to, ...p1.data },
      period_2: { from: period2_from, to: period2_to, ...p2.data },
      amount_difference: amountDifference,
      percentage_change: percentageChange,
      invoice_count_difference: p1.data.invoice_count - p2.data.invoice_count,
    },
  };
}

export async function getSalesTrend(db, { group_by = 'month', date_from, date_to } = {}) {
  const safeGroup = TREND_TRUNC_ALLOWLIST[group_by] ? group_by : 'month';
  return getSalesByDateRange(db, { date_from, date_to, group_by: safeGroup });
}

async function resolveCustomerFilter(customerQuery, params) {
  const trimmed = String(customerQuery || '').trim();
  params.push(trimmed);
  params.push(`%${trimmed}%`);
  return `(c.customer_code ILIKE $${params.length - 1} OR c.full_name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`;
}

export async function getCustomerSalesSummary(db, { customer_code, customer_name } = {}) {
  const search = customer_code || customer_name;
  if (!search || !String(search).trim()) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }

  const params = [];
  const custClause = await resolveCustomerFilter(search, params);

  const res = await db.query(
    `
    WITH sale_totals AS (
      SELECT
        s.id AS sale_id,
        s.customer_id,
        COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0) + s.tax_amount - s.discount_amount AS invoice_total
      FROM sales s
      JOIN sale_items si ON si.sale_id = s.id
      WHERE s.status = 'completed'
      GROUP BY s.id, s.customer_id, s.tax_amount, s.discount_amount
    ),
    sale_paid AS (
      SELECT pa.sale_id, SUM(pa.allocated_amount) AS paid_total
      FROM payment_allocations pa
      WHERE pa.sale_id IS NOT NULL
      GROUP BY pa.sale_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      COUNT(st.sale_id)::int AS invoice_count,
      ROUND(COALESCE(SUM(st.invoice_total), 0), 2)::float8 AS total_sales,
      ROUND(COALESCE(AVG(st.invoice_total), 0), 2)::float8 AS average_invoice_value,
      ROUND(COALESCE(SUM(COALESCE(sp.paid_total, 0)), 0), 2)::float8 AS total_paid,
      ROUND(COALESCE(SUM(st.invoice_total - COALESCE(sp.paid_total, 0)), 0), 2)::float8 AS outstanding_balance
    FROM customers c
    LEFT JOIN sale_totals st ON st.customer_id = c.id
    LEFT JOIN sale_paid sp ON sp.sale_id = st.sale_id
    WHERE ${custClause}
    GROUP BY c.id, c.customer_code, c.full_name, c.phone
    ORDER BY total_sales DESC
    LIMIT 5
    `,
    params
  );

  return {
    success: true,
    type: 'customer_sales_summary',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getCustomerSalesHistory(
  db,
  { customer_code, customer_name, date_from, date_to, limit = 20, offset = 0, supportsInstallments = false } = {}
) {
  const search = customer_code || customer_name;
  if (!search || !String(search).trim()) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }

  const params = [];
  const custClause = await resolveCustomerFilter(search, params);
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const hasContractsTable = supportsInstallments
    ? Boolean(
        (await db.query("SELECT to_regclass('public.installment_contracts') AS ref")).rows[0]?.ref
      )
    : false;

  const contractJoin = hasContractsTable
    ? 'LEFT JOIN installment_contracts ic ON ic.sale_id = s.id'
    : '';
  const contractSelect = hasContractsTable
    ? 'ic.contract_number'
    : 'NULL::varchar AS contract_number';

  const res = await db.query(
    `
    WITH sale_totals AS (
      SELECT
        s.id AS sale_id,
        COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0) + s.tax_amount - s.discount_amount AS invoice_total
      FROM sales s
      LEFT JOIN sale_items si ON si.sale_id = s.id
      GROUP BY s.id, s.tax_amount, s.discount_amount
    ),
    sale_paid AS (
      SELECT
        pa.sale_id,
        SUM(pa.allocated_amount) AS paid_total,
        STRING_AGG(DISTINCT p.payment_method, ', ' ORDER BY p.payment_method) AS payment_methods
      FROM payment_allocations pa
      JOIN payments p ON p.id = pa.payment_id AND p.payment_direction = 'inbound'
      WHERE pa.sale_id IS NOT NULL
      GROUP BY pa.sale_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      s.invoice_number,
      TO_CHAR(s.sale_date, 'YYYY-MM-DD') AS sale_date,
      s.sale_type AS raw_sale_type,
      s.status,
      ${contractSelect},
      sp.payment_methods,
      ROUND(st.invoice_total, 2)::float8 AS invoice_amount,
      ROUND(COALESCE(sp.paid_total, 0), 2)::float8 AS paid_amount,
      ROUND(GREATEST(st.invoice_total - COALESCE(sp.paid_total, 0), 0), 2)::float8 AS outstanding_amount
    FROM sales s
    JOIN customers c ON c.id = s.customer_id
    JOIN sale_totals st ON st.sale_id = s.id
    LEFT JOIN sale_paid sp ON sp.sale_id = s.id
    ${contractJoin}
    WHERE ${custClause} ${dateFilter}
    ORDER BY s.sale_date DESC, s.invoice_number DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  const normalizedRows = res.rows.map((row) => {
    const isInstallment = Boolean(hasContractsTable && row.contract_number);
    const saleType = isInstallment
      ? 'installment'
      : row.raw_sale_type === 'installment'
      ? row.outstanding_amount <= 0
        ? 'cash'
        : 'credit'
      : row.raw_sale_type;
    const paymentStatus =
      row.outstanding_amount <= 0
        ? 'paid'
        : row.paid_amount > 0
        ? 'partially_paid'
        : 'unpaid';

    return {
      customer_code: row.customer_code,
      full_name: row.full_name,
      invoice_number: row.invoice_number,
      sale_date: row.sale_date,
      sale_type: saleType,
      is_installment: isInstallment,
      ...(isInstallment ? { installment_contract_number: row.contract_number } : {}),
      payment_method: row.payment_methods || 'Not recorded',
      payment_status: paymentStatus,
      status: row.status,
      invoice_amount: row.invoice_amount,
      paid_amount: row.paid_amount,
      outstanding_amount: row.outstanding_amount,
    };
  });

  return {
    success: true,
    type: 'customer_sales_history',
    currency: 'PKR',
    limit: safeLimit,
    offset: safeOffset,
    data: normalizedRows,
  };
}

export async function getCustomerSaleDetails(
  db,
  { customer_code, customer_name, invoice_number, supportsInstallments = false } = {}
) {
  if (invoice_number) {
    return getSalesInvoiceDetails(db, { invoice_number, supportsInstallments });
  }
  const history = await getCustomerSalesHistory(db, {
    customer_code,
    customer_name,
    limit: 1,
    offset: 0,
    supportsInstallments,
  });
  if (!history.success || history.data.length === 0) {
    return { success: true, type: 'customer_sale_details', data: null };
  }
  return getSalesInvoiceDetails(db, {
    invoice_number: history.data[0].invoice_number,
    supportsInstallments,
  });
}

export async function getTopCustomersBySales(db, { limit = 5, date_from, date_to } = {}) {
  const safeLimit = clampLimit(limit, 5, 20);
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  params.push(safeLimit);

  const res = await db.query(
    `
    WITH sale_totals AS (
      SELECT
        s.id AS sale_id,
        s.customer_id,
        COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0) + s.tax_amount - s.discount_amount AS invoice_total
      FROM sales s
      JOIN sale_items si ON si.sale_id = s.id
      WHERE s.status = 'completed' ${dateFilter}
      GROUP BY s.id, s.customer_id, s.tax_amount, s.discount_amount
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      c.city,
      COUNT(st.sale_id)::int AS invoice_count,
      ROUND(SUM(st.invoice_total), 2)::float8 AS total_sales
    FROM sale_totals st
    JOIN customers c ON c.id = st.customer_id
    GROUP BY c.id, c.customer_code, c.full_name, c.phone, c.city
    ORDER BY total_sales DESC, invoice_count DESC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'top_customers_by_sales',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getCustomerSalesByDateRange(
  db,
  { customer_code, customer_name, date_from, date_to, supportsInstallments = false } = {}
) {
  return getCustomerSalesHistory(db, {
    customer_code,
    customer_name,
    date_from,
    date_to,
    limit: 50,
    offset: 0,
    supportsInstallments,
  });
}

export async function searchSalesInvoice(
  db,
  { query, date_from, date_to, limit = 10, supportsInstallments = false } = {}
) {
  const trimmed = String(query || '').trim();
  const params = [];
  const clauses = [];

  if (trimmed) {
    params.push(trimmed, `%${trimmed}%`);
    clauses.push(
      `(s.invoice_number ILIKE $${params.length - 1} OR s.invoice_number ILIKE $${params.length} OR c.customer_code ILIKE $${params.length - 1} OR c.full_name ILIKE $${params.length})`
    );
  }
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 10, 50);
  params.push(safeLimit);

  const hasContractsTable = supportsInstallments
    ? Boolean(
        (await db.query("SELECT to_regclass('public.installment_contracts') AS ref")).rows[0]?.ref
      )
    : false;
  const contractJoin = hasContractsTable
    ? 'LEFT JOIN installment_contracts ic ON ic.sale_id = s.id'
    : '';
  const contractSelect = hasContractsTable
    ? 'ic.contract_number'
    : 'NULL::varchar AS contract_number';

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')} ${dateFilter}` : `WHERE 1=1 ${dateFilter}`;

  const res = await db.query(
    `
    WITH paid AS (
      SELECT
        pa.sale_id,
        SUM(pa.allocated_amount) AS paid_amount,
        STRING_AGG(DISTINCT p.payment_method, ', ' ORDER BY p.payment_method) AS payment_methods
      FROM payment_allocations pa
      JOIN payments p ON p.id = pa.payment_id AND p.payment_direction = 'inbound'
      WHERE pa.sale_id IS NOT NULL
      GROUP BY pa.sale_id
    )
    SELECT
      s.invoice_number,
      TO_CHAR(s.sale_date, 'YYYY-MM-DD') AS sale_date,
      s.sale_type AS raw_sale_type,
      s.status,
      ${contractSelect},
      paid.payment_methods,
      c.customer_code,
      c.full_name AS customer_name,
      ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0) + s.tax_amount - s.discount_amount, 2)::float8 AS invoice_total,
      ROUND(COALESCE(paid.paid_amount, 0), 2)::float8 AS paid_amount
    FROM sales s
    JOIN customers c ON c.id = s.customer_id
    LEFT JOIN sale_items si ON si.sale_id = s.id
    LEFT JOIN paid ON paid.sale_id = s.id
    ${contractJoin}
    ${whereSql}
    GROUP BY s.id, s.invoice_number, s.sale_date, s.sale_type, s.status, ${hasContractsTable ? 'ic.contract_number, ' : ''}paid.payment_methods, paid.paid_amount, c.customer_code, c.full_name, s.tax_amount, s.discount_amount
    ORDER BY s.sale_date DESC, s.invoice_number DESC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'search_sales_invoice',
    currency: 'PKR',
    data: res.rows.map((row) => {
      const isInstallment = Boolean(hasContractsTable && row.contract_number);
      const outstanding = Number(Math.max(row.invoice_total - row.paid_amount, 0).toFixed(2));
      const saleType = isInstallment
        ? 'installment'
        : row.raw_sale_type === 'installment'
        ? outstanding <= 0
          ? 'cash'
          : 'credit'
        : row.raw_sale_type;
      return {
        invoice_number: row.invoice_number,
        sale_date: row.sale_date,
        sale_type: saleType,
        is_installment: isInstallment,
        payment_method: row.payment_methods || 'Not recorded',
        payment_status: outstanding <= 0 ? 'paid' : row.paid_amount > 0 ? 'partially_paid' : 'unpaid',
        status: row.status,
        customer_code: row.customer_code,
        customer_name: row.customer_name,
        invoice_total: row.invoice_total,
        paid_amount: row.paid_amount,
        outstanding_amount: outstanding,
      };
    }),
  };
}

export async function getSalesInvoiceDetails(
  db,
  { invoice_number, supportsInstallments = false } = {}
) {
  const trimmed = String(invoice_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'invoice_number is required.' };
  }

  const hasContractsTable = supportsInstallments
    ? Boolean(
        (await db.query("SELECT to_regclass('public.installment_contracts') AS ref")).rows[0]?.ref
      )
    : false;
  const contractJoin = hasContractsTable
    ? 'LEFT JOIN installment_contracts ic ON ic.sale_id = s.id'
    : '';
  const contractSelect = hasContractsTable
    ? 'ic.contract_number'
    : 'NULL::varchar AS contract_number';

  const headerRes = await db.query(
    `
    SELECT
      s.id,
      s.invoice_number,
      TO_CHAR(s.sale_date, 'YYYY-MM-DD') AS sale_date,
      s.sale_type AS raw_sale_type,
      s.discount_amount,
      s.tax_amount,
      s.status,
      s.notes,
      ${contractSelect},
      c.customer_code,
      c.full_name AS customer_name,
      c.phone AS customer_phone,
      c.city AS customer_city
    FROM sales s
    JOIN customers c ON c.id = s.customer_id
    ${contractJoin}
    WHERE s.invoice_number ILIKE $1
    LIMIT 1
    `,
    [trimmed]
  );

  if (headerRes.rows.length === 0) {
    return { success: true, type: 'sales_invoice_details', data: null };
  }

  const header = headerRes.rows[0];
  const [itemsRes, paidRes] = await Promise.all([
    db.query(
      `
      SELECT
        pr.product_code,
        pr.product_name,
        pr.brand,
        pr.model_number,
        si.quantity,
        si.unit_price::float8 AS unit_price,
        si.discount_amount::float8 AS discount_amount,
        ROUND((si.quantity * si.unit_price) - si.discount_amount, 2)::float8 AS line_total
      FROM sale_items si
      JOIN products pr ON pr.id = si.product_id
      WHERE si.sale_id = $1
      ORDER BY pr.product_name ASC
      `,
      [header.id]
    ),
    db.query(
      `
      SELECT
        ROUND(COALESCE(SUM(pa.allocated_amount), 0), 2)::float8 AS paid_amount,
        STRING_AGG(DISTINCT p.payment_method, ', ' ORDER BY p.payment_method) AS payment_methods
      FROM payment_allocations pa
      JOIN payments p ON p.id = pa.payment_id AND p.payment_direction = 'inbound'
      WHERE pa.sale_id = $1
      `,
      [header.id]
    ),
  ]);

  const itemsSubtotal = itemsRes.rows.reduce((sum, item) => sum + item.line_total, 0);
  const invoiceTotal = Number(
    (itemsSubtotal + Number(header.tax_amount) - Number(header.discount_amount)).toFixed(2)
  );
  const paidAmount = paidRes.rows[0]?.paid_amount ?? 0;
  const outstandingAmount = Number(Math.max(invoiceTotal - paidAmount, 0).toFixed(2));
  const isInstallment = Boolean(hasContractsTable && header.contract_number);
  const saleType = isInstallment
    ? 'installment'
    : header.raw_sale_type === 'installment'
    ? outstandingAmount <= 0
      ? 'cash'
      : 'credit'
    : header.raw_sale_type;

  return {
    success: true,
    type: 'sales_invoice_details',
    currency: 'PKR',
    data: {
      invoice_number: header.invoice_number,
      sale_date: header.sale_date,
      sale_type: saleType,
      is_installment: isInstallment,
      ...(isInstallment ? { installment_contract_number: header.contract_number } : {}),
      payment_method: paidRes.rows[0]?.payment_methods || 'Not recorded',
      payment_status:
        outstandingAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partially_paid' : 'unpaid',
      status: header.status,
      customer: {
        customer_code: header.customer_code,
        full_name: header.customer_name,
        phone: header.customer_phone,
        city: header.customer_city,
      },
      items: itemsRes.rows,
      header_discount: Number(header.discount_amount),
      tax_amount: Number(header.tax_amount),
      invoice_total: invoiceTotal,
      paid_amount: paidAmount,
      outstanding_amount: outstandingAmount,
    },
  };
}

export async function getSalesInvoiceItems(db, { invoice_number } = {}) {
  const details = await getSalesInvoiceDetails(db, { invoice_number });
  if (!details.success) return details;
  return {
    success: true,
    type: 'sales_invoice_items',
    invoice_number,
    currency: 'PKR',
    data: details.data ? details.data.items : [],
  };
}

export async function getSalesInvoicePaymentStatus(db, { invoice_number } = {}) {
  const trimmed = String(invoice_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'invoice_number is required.' };
  }

  const res = await db.query(
    `
    WITH inv AS (
      SELECT
        s.id,
        s.invoice_number,
        s.status,
        COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0) + s.tax_amount - s.discount_amount AS invoice_total
      FROM sales s
      LEFT JOIN sale_items si ON si.sale_id = s.id
      WHERE s.invoice_number ILIKE $1
      GROUP BY s.id, s.invoice_number, s.status, s.tax_amount, s.discount_amount
    ),
    paid AS (
      SELECT pa.sale_id, COALESCE(SUM(pa.allocated_amount), 0) AS paid_amount
      FROM payment_allocations pa
      WHERE pa.sale_id IS NOT NULL
      GROUP BY pa.sale_id
    )
    SELECT
      inv.invoice_number,
      inv.status AS invoice_status,
      ROUND(inv.invoice_total, 2)::float8 AS invoice_total,
      ROUND(COALESCE(paid.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(GREATEST(inv.invoice_total - COALESCE(paid.paid_amount, 0), 0), 2)::float8 AS outstanding_amount
    FROM inv
    LEFT JOIN paid ON paid.sale_id = inv.id
    `,
    [trimmed]
  );

  const row = res.rows[0];
  if (!row) {
    return { success: true, type: 'sales_invoice_payment_status', data: null };
  }

  const payment_status =
    row.outstanding_amount <= 0
      ? 'paid'
      : row.paid_amount > 0
      ? 'partially_paid'
      : 'unpaid';

  return {
    success: true,
    type: 'sales_invoice_payment_status',
    currency: 'PKR',
    data: { ...row, payment_status },
  };
}

export async function getRecentSalesInvoices(
  db,
  { limit = 10, customer_code, date_from, date_to, supportsInstallments = false } = {}
) {
  return searchSalesInvoice(db, {
    query: customer_code || '',
    date_from,
    date_to,
    limit,
    supportsInstallments,
  });
}

export async function getProductSalesSummary(
  db,
  { product_code, product_name, date_from, date_to } = {}
) {
  const search = String(product_code || product_name || '').trim();
  if (!search) {
    return { success: false, error: 'product_code or product_name is required.' };
  }

  const params = [search, `%${search}%`];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      pr.brand,
      pr.model_number,
      COUNT(DISTINCT s.id)::int AS invoice_count,
      COALESCE(SUM(si.quantity), 0)::int AS sold_quantity,
      ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0), 2)::float8 AS total_sales
    FROM products pr
    LEFT JOIN sale_items si ON si.product_id = pr.id
    LEFT JOIN sales s ON s.id = si.sale_id AND s.status = 'completed' ${dateFilter}
    WHERE pr.product_code ILIKE $1 OR pr.product_name ILIKE $2 OR pr.model_number ILIKE $2
    GROUP BY pr.id, pr.product_code, pr.product_name, pr.brand, pr.model_number
    ORDER BY total_sales DESC
    LIMIT 10
    `,
    params
  );

  return {
    success: true,
    type: 'product_sales_summary',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getTopSellingProducts(
  db,
  { sort_by = 'sales_amount', limit = 10, date_from, date_to } = {}
) {
  const safeLimit = clampLimit(limit, 10, 50);
  const orderCol = sort_by === 'quantity' ? 'sold_quantity DESC' : 'total_sales DESC';
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  params.push(safeLimit);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      pr.brand,
      pr.model_number,
      cat.category_name,
      COUNT(DISTINCT s.id)::int AS invoice_count,
      COALESCE(SUM(si.quantity), 0)::int AS sold_quantity,
      ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0), 2)::float8 AS total_sales
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id AND s.status = 'completed' ${dateFilter}
    JOIN products pr ON pr.id = si.product_id
    JOIN categories cat ON cat.id = pr.category_id
    GROUP BY pr.id, pr.product_code, pr.product_name, pr.brand, pr.model_number, cat.category_name
    ORDER BY ${orderCol}, pr.product_name ASC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'top_selling_products',
    sort_by: sort_by === 'quantity' ? 'quantity' : 'sales_amount',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getLowestSellingProducts(
  db,
  { sort_by = 'quantity', limit = 10, date_from, date_to } = {}
) {
  const safeLimit = clampLimit(limit, 10, 50);
  const orderCol = sort_by === 'sales_amount' ? 'total_sales ASC' : 'sold_quantity ASC';
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  params.push(safeLimit);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      pr.brand,
      pr.model_number,
      cat.category_name,
      COUNT(DISTINCT s.id)::int AS invoice_count,
      COALESCE(SUM(si.quantity), 0)::int AS sold_quantity,
      ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0), 2)::float8 AS total_sales
    FROM products pr
    JOIN categories cat ON cat.id = pr.category_id
    LEFT JOIN sale_items si ON si.product_id = pr.id
    LEFT JOIN sales s ON s.id = si.sale_id AND s.status = 'completed' ${dateFilter}
    GROUP BY pr.id, pr.product_code, pr.product_name, pr.brand, pr.model_number, cat.category_name
    ORDER BY ${orderCol}, pr.product_name ASC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'lowest_selling_products',
    sort_by: sort_by === 'sales_amount' ? 'sales_amount' : 'quantity',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getProductSalesHistory(
  db,
  { product_code, product_name, date_from, date_to, limit = 20, offset = 0 } = {}
) {
  const search = String(product_code || product_name || '').trim();
  if (!search) {
    return { success: false, error: 'product_code or product_name is required.' };
  }

  const params = [search, `%${search}%`];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      s.invoice_number,
      TO_CHAR(s.sale_date, 'YYYY-MM-DD') AS sale_date,
      c.customer_code,
      c.full_name AS customer_name,
      si.quantity,
      si.unit_price::float8 AS unit_price,
      ROUND((si.quantity * si.unit_price) - si.discount_amount, 2)::float8 AS line_amount
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id AND s.status = 'completed' ${dateFilter}
    JOIN products pr ON pr.id = si.product_id
    JOIN customers c ON c.id = s.customer_id
    WHERE pr.product_code ILIKE $1 OR pr.product_name ILIKE $2
    ORDER BY s.sale_date DESC, s.invoice_number DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'product_sales_history',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getSalesBreakdown(
  db,
  {
    group_by = 'category',
    date_from,
    date_to,
    sort_by = 'sales_amount',
    limit = 10,
    category,
    brand,
    model,
    product,
  } = {}
) {
  if (UNSUPPORTED_DIMENSIONS.has(group_by)) {
    return {
      success: false,
      supported: false,
      group_by,
      error: `Grouping by "${group_by}" is not supported by the current tenant schema. Supported dimensions: category, brand, model, product, payment_method.`,
    };
  }

  if (group_by === 'payment_method') {
    return getSalesByPaymentMethod(db, { date_from, date_to });
  }

  const groupDef = BREAKDOWN_GROUP_ALLOWLIST[group_by];
  if (!groupDef) {
    return {
      success: false,
      error: `Invalid group_by "${group_by}". Allowed: category, brand, model, product, payment_method.`,
    };
  }

  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  const filters = [];

  if (category) {
    params.push(`%${String(category).trim()}%`);
    filters.push(`(cat.category_name ILIKE $${params.length} OR cat.category_slug ILIKE $${params.length})`);
  }
  if (brand) {
    params.push(`%${String(brand).trim()}%`);
    filters.push(`pr.brand ILIKE $${params.length}`);
  }
  if (model) {
    params.push(`%${String(model).trim()}%`);
    filters.push(`pr.model_number ILIKE $${params.length}`);
  }
  if (product) {
    params.push(`%${String(product).trim()}%`);
    filters.push(`(pr.product_name ILIKE $${params.length} OR pr.product_code ILIKE $${params.length})`);
  }

  const extraWhere = filters.length ? ` AND ${filters.join(' AND ')}` : '';
  const sortMap = {
    sales_amount: 'sales_amount DESC',
    quantity: 'sold_quantity DESC',
    invoice_count: 'invoice_count DESC',
  };
  const orderSql = sortMap[sort_by] || 'sales_amount DESC';
  const safeLimit = clampLimit(limit, 10, 50);
  params.push(safeLimit);

  const res = await db.query(
    `
    WITH grouped AS (
      SELECT
        ${groupDef.labelExpr} AS group_label,
        ${groupDef.codeExpr} AS group_code,
        ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0), 2)::float8 AS sales_amount,
        COALESCE(SUM(si.quantity), 0)::int AS sold_quantity,
        COUNT(DISTINCT s.id)::int AS invoice_count
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id AND s.status = 'completed' ${dateFilter}
      JOIN products pr ON pr.id = si.product_id
      JOIN categories cat ON cat.id = pr.category_id
      WHERE 1=1 ${extraWhere}
      GROUP BY ${groupDef.labelExpr}, ${groupDef.codeExpr}
    ),
    grand AS (
      SELECT COALESCE(SUM(sales_amount), 0) AS total_amt FROM grouped
    )
    SELECT
      g.group_label,
      g.group_code,
      g.sales_amount,
      g.sold_quantity,
      g.invoice_count,
      CASE
        WHEN grand.total_amt > 0 THEN ROUND(((g.sales_amount / grand.total_amt) * 100)::numeric, 2)::float8
        ELSE 0
      END AS contribution_percent
    FROM grouped g, grand
    ORDER BY ${orderSql}, g.group_label ASC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'sales_breakdown',
    group_by,
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getCategorySalesDetails(db, { category, date_from, date_to } = {}) {
  return getSalesBreakdown(db, {
    group_by: 'product',
    category,
    date_from,
    date_to,
    limit: 50,
  });
}

export async function getTopSellingCategories(
  db,
  { sort_by = 'sales_amount', limit = 10, date_from, date_to } = {}
) {
  return getSalesBreakdown(db, {
    group_by: 'category',
    sort_by,
    limit,
    date_from,
    date_to,
  });
}

export async function compareCategorySales(db, { categories = [], date_from, date_to } = {}) {
  const all = await getSalesBreakdown(db, {
    group_by: 'category',
    date_from,
    date_to,
    limit: 50,
  });
  if (!Array.isArray(categories) || categories.length === 0) return all;

  const needles = categories.map((c) => String(c).trim().toLowerCase());
  return {
    ...all,
    type: 'compare_category_sales',
    data: all.data.filter(
      (row) =>
        needles.some(
          (n) =>
            row.group_label.toLowerCase().includes(n) ||
            row.group_code.toLowerCase().includes(n)
        )
    ),
  };
}

export async function getModelSalesSummary(db, { model_number, date_from, date_to } = {}) {
  return getSalesBreakdown(db, {
    group_by: 'model',
    model: model_number,
    date_from,
    date_to,
    limit: 20,
  });
}

export async function getModelSalesHistory(
  db,
  { model_number, date_from, date_to, limit = 20, offset = 0 } = {}
) {
  const search = String(model_number || '').trim();
  if (!search) {
    return { success: false, error: 'model_number is required.' };
  }

  const params = [`%${search}%`];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    SELECT
      pr.model_number,
      pr.product_code,
      pr.product_name,
      s.invoice_number,
      TO_CHAR(s.sale_date, 'YYYY-MM-DD') AS sale_date,
      c.customer_code,
      c.full_name AS customer_name,
      si.quantity,
      si.unit_price::float8 AS unit_price,
      ROUND((si.quantity * si.unit_price) - si.discount_amount, 2)::float8 AS line_amount
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id AND s.status = 'completed' ${dateFilter}
    JOIN products pr ON pr.id = si.product_id
    JOIN customers c ON c.id = s.customer_id
    WHERE pr.model_number ILIKE $1 OR pr.product_name ILIKE $1
    ORDER BY s.sale_date DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'model_sales_history',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getTopSellingModels(
  db,
  { sort_by = 'sales_amount', limit = 10, date_from, date_to } = {}
) {
  return getSalesBreakdown(db, {
    group_by: 'model',
    sort_by,
    limit,
    date_from,
    date_to,
  });
}

export async function getLowestSellingModels(
  db,
  { sort_by = 'quantity', limit = 10, date_from, date_to } = {}
) {
  return getLowestSellingProducts(db, { sort_by, limit, date_from, date_to });
}

export async function compareModelSales(db, { models = [], date_from, date_to } = {}) {
  const all = await getSalesBreakdown(db, {
    group_by: 'model',
    date_from,
    date_to,
    limit: 50,
  });
  if (!Array.isArray(models) || models.length === 0) return all;

  const needles = models.map((m) => String(m).trim().toLowerCase());
  return {
    ...all,
    type: 'compare_model_sales',
    data: all.data.filter(
      (row) =>
        needles.some(
          (n) =>
            row.group_label.toLowerCase().includes(n) ||
            row.group_code.toLowerCase().includes(n)
        )
    ),
  };
}

export async function getBrandSalesSummary(db, { brand, date_from, date_to } = {}) {
  return getSalesBreakdown(db, {
    group_by: 'brand',
    brand,
    date_from,
    date_to,
    limit: 25,
  });
}

export async function getSalesByPaymentMethod(db, { date_from, date_to } = {}) {
  const params = [];
  const clauses = [];
  if (date_from) {
    params.push(date_from);
    clauses.push(`p.payment_date >= $${params.length}::date`);
  }
  if (date_to) {
    params.push(date_to);
    clauses.push(`p.payment_date <= $${params.length}::date`);
  }
  const extraWhere = clauses.length ? ` AND ${clauses.join(' AND ')}` : '';

  const res = await db.query(
    `
    SELECT
      p.payment_method,
      COUNT(DISTINCT p.id)::int AS transaction_count,
      ROUND(COALESCE(SUM(pa.allocated_amount), 0), 2)::float8 AS total_amount
    FROM payments p
    JOIN payment_allocations pa ON pa.payment_id = p.id
    WHERE p.payment_direction = 'inbound'
      AND pa.sale_id IS NOT NULL ${extraWhere}
    GROUP BY p.payment_method
    ORDER BY total_amount DESC
    `,
    params
  );

  return {
    success: true,
    type: 'sales_by_payment_method',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getSalesProfitSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);

  const res = await db.query(
    `
    SELECT
      COUNT(DISTINCT s.id)::int AS invoice_count,
      COALESCE(SUM(si.quantity), 0)::int AS sold_quantity,
      ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0), 2)::float8 AS sales_amount,
      ROUND(COALESCE(SUM(si.quantity * si.unit_cost_at_sale), 0), 2)::float8 AS cost_amount
    FROM sale_items si
    JOIN sales s ON s.id = si.sale_id
    WHERE s.status = 'completed' ${dateFilter}
    `,
    params
  );

  const row = res.rows[0];
  const grossProfit = Number((row.sales_amount - row.cost_amount).toFixed(2));
  const marginPercent =
    row.sales_amount > 0
      ? Number(((grossProfit / row.sales_amount) * 100).toFixed(2))
      : 0;

  return {
    success: true,
    type: 'sales_profit_summary',
    currency: 'PKR',
    data: {
      invoice_count: row.invoice_count,
      sold_quantity: row.sold_quantity,
      sales_amount: row.sales_amount,
      cost_amount: row.cost_amount,
      gross_profit: grossProfit,
      margin_percent: marginPercent,
    },
  };
}

export async function getSalesDiscountSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);

  const res = await db.query(
    `
    WITH item_disc AS (
      SELECT sale_id, SUM(discount_amount) AS item_discount
      FROM sale_items
      GROUP BY sale_id
    )
    SELECT
      COUNT(s.id)::int AS invoice_count,
      ROUND(COALESCE(SUM(s.discount_amount), 0), 2)::float8 AS header_discounts,
      ROUND(COALESCE(SUM(COALESCE(id.item_discount, 0)), 0), 2)::float8 AS item_discounts,
      ROUND(COALESCE(SUM(s.discount_amount + COALESCE(id.item_discount, 0)), 0), 2)::float8 AS total_discounts
    FROM sales s
    LEFT JOIN item_disc id ON id.sale_id = s.id
    WHERE s.status = 'completed' ${dateFilter}
    `,
    params
  );

  return {
    success: true,
    type: 'sales_discount_summary',
    currency: 'PKR',
    data: res.rows[0],
  };
}

export async function getSalesReturnSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('s', date_from, date_to, params);

  const res = await db.query(
    `
    SELECT
      COUNT(DISTINCT s.id)::int AS return_invoice_count,
      COALESCE(SUM(si.quantity), 0)::int AS returned_quantity,
      ROUND(COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0), 2)::float8 AS returned_amount
    FROM sales s
    LEFT JOIN sale_items si ON si.sale_id = s.id
    WHERE s.status = 'returned' ${dateFilter}
    `,
    params
  );

  return {
    success: true,
    type: 'sales_return_summary',
    currency: 'PKR',
    data: res.rows[0],
  };
}
