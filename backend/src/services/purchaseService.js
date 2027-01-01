/**
 * Tenant-scoped Purchase reporting and analytics service.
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
  supplier: {
    labelExpr: 'sup.supplier_name',
    codeExpr: 'sup.supplier_code',
  },
};

const UNSUPPORTED_DIMENSIONS = new Set(['subcategory', 'company', 'branch']);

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
    clauses.push(`${alias}.purchase_date >= $${params.length}::date`);
  }
  if (dateTo) {
    params.push(dateTo);
    clauses.push(`${alias}.purchase_date <= $${params.length}::date`);
  }
  return clauses.length ? ` AND ${clauses.join(' AND ')}` : '';
}

export async function getPurchaseSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);

  const res = await db.query(
    `
    WITH item_agg AS (
      SELECT
        pi.purchase_id,
        SUM(pi.quantity)::int AS qty,
        SUM(pi.quantity * pi.unit_cost) AS items_subtotal
      FROM purchase_items pi
      GROUP BY pi.purchase_id
    )
    SELECT
      COUNT(p.id)::int AS invoice_count,
      COALESCE(SUM(ia.qty), 0)::int AS total_quantity,
      ROUND(COALESCE(SUM(ia.items_subtotal + p.tax_amount - p.discount_amount), 0), 2)::float8 AS total_purchases,
      ROUND(COALESCE(SUM(p.discount_amount), 0), 2)::float8 AS total_discounts,
      ROUND(COALESCE(AVG(ia.items_subtotal + p.tax_amount - p.discount_amount), 0), 2)::float8 AS average_invoice_value
    FROM purchases p
    LEFT JOIN item_agg ia ON ia.purchase_id = p.id
    WHERE p.status = 'received' ${dateFilter}
    `,
    params
  );

  const row = res.rows[0];
  return {
    success: true,
    type: 'purchase_summary',
    data: {
      total_purchases: row.total_purchases,
      invoice_count: row.invoice_count,
      total_quantity: row.total_quantity,
      average_invoice_value: row.average_invoice_value,
      total_discounts: row.total_discounts,
      currency: 'PKR',
    },
  };
}

export async function getPurchasesByDateRange(db, { date_from, date_to, group_by } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);

  if (group_by && TREND_TRUNC_ALLOWLIST[group_by]) {
    const unit = TREND_TRUNC_ALLOWLIST[group_by];
    const res = await db.query(
      `
      WITH pur_totals AS (
        SELECT
          p.id,
          p.purchase_date,
          COALESCE(SUM(pi.quantity), 0)::int AS qty,
          COALESCE(SUM(pi.quantity * pi.unit_cost), 0) + p.tax_amount - p.discount_amount AS total
        FROM purchases p
        LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
        WHERE p.status = 'received' ${dateFilter}
        GROUP BY p.id, p.purchase_date, p.tax_amount, p.discount_amount
      )
      SELECT
        TO_CHAR(DATE_TRUNC('${unit}', purchase_date), 'YYYY-MM-DD') AS period_start,
        COUNT(*)::int AS invoice_count,
        COALESCE(SUM(qty), 0)::int AS purchased_quantity,
        ROUND(COALESCE(SUM(total), 0), 2)::float8 AS total_purchases
      FROM pur_totals
      GROUP BY DATE_TRUNC('${unit}', purchase_date)
      ORDER BY DATE_TRUNC('${unit}', purchase_date) ASC
      `,
      params
    );

    return {
      success: true,
      type: 'purchases_by_date_range',
      group_by: unit,
      currency: 'PKR',
      data: res.rows,
    };
  }

  return getPurchaseSummary(db, { date_from, date_to });
}

export async function getDailyPurchaseSummary(db, { date } = {}) {
  const targetDate = date || new Date().toISOString().slice(0, 10);
  const summary = await getPurchaseSummary(db, { date_from: targetDate, date_to: targetDate });
  return {
    success: true,
    type: 'daily_purchase_summary',
    date: targetDate,
    data: summary.data,
  };
}

export async function getMonthlyPurchaseSummary(db, { month, year } = {}) {
  const now = new Date();
  const targetYear = Number.parseInt(year, 10) || now.getUTCFullYear();
  const targetMonth = Number.parseInt(month, 10) || now.getUTCMonth() + 1;
  const start = `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const end = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const summary = await getPurchaseSummary(db, { date_from: start, date_to: end });
  return {
    success: true,
    type: 'monthly_purchase_summary',
    month: targetMonth,
    year: targetYear,
    data: summary.data,
  };
}

export async function getYearlyPurchaseSummary(
  db,
  { year, include_monthly_breakdown = true } = {}
) {
  const targetYear = Number.parseInt(year, 10) || new Date().getUTCFullYear();
  const start = `${targetYear}-01-01`;
  const end = `${targetYear}-12-31`;

  const summary = await getPurchaseSummary(db, { date_from: start, date_to: end });
  let monthly_breakdown = [];

  if (include_monthly_breakdown) {
    const trend = await getPurchasesByDateRange(db, {
      date_from: start,
      date_to: end,
      group_by: 'month',
    });
    monthly_breakdown = trend.data || [];
  }

  return {
    success: true,
    type: 'yearly_purchase_summary',
    year: targetYear,
    data: {
      ...summary.data,
      monthly_breakdown,
    },
  };
}

export async function comparePurchasePeriods(
  db,
  { period1_from, period1_to, period2_from, period2_to }
) {
  const [p1, p2] = await Promise.all([
    getPurchaseSummary(db, { date_from: period1_from, date_to: period1_to }),
    getPurchaseSummary(db, { date_from: period2_from, date_to: period2_to }),
  ]);

  const currentVal = p1.data.total_purchases;
  const previousVal = p2.data.total_purchases;
  const amountDifference = Number((currentVal - previousVal).toFixed(2));
  const percentageChange =
    previousVal === 0
      ? currentVal === 0
        ? 0
        : null
      : Number((((currentVal - previousVal) / previousVal) * 100).toFixed(2));

  return {
    success: true,
    type: 'compare_purchase_periods',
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

export async function getPurchaseTrend(db, { group_by = 'month', date_from, date_to } = {}) {
  const safeGroup = TREND_TRUNC_ALLOWLIST[group_by] ? group_by : 'month';
  return getPurchasesByDateRange(db, { date_from, date_to, group_by: safeGroup });
}

function buildSupplierFilter(supplierQuery, params) {
  const trimmed = String(supplierQuery || '').trim();
  params.push(trimmed, `%${trimmed}%`);
  return `(sup.supplier_code ILIKE $${params.length - 1} OR sup.supplier_name ILIKE $${params.length} OR sup.phone ILIKE $${params.length})`;
}

export async function getSupplierPurchaseSummary(db, { supplier_code, supplier_name } = {}) {
  const search = supplier_code || supplier_name;
  if (!search || !String(search).trim()) {
    return { success: false, error: 'supplier_code or supplier_name is required.' };
  }

  const params = [];
  const supClause = buildSupplierFilter(search, params);

  const res = await db.query(
    `
    WITH pur_totals AS (
      SELECT
        p.id AS purchase_id,
        p.supplier_id,
        COALESCE(SUM(pi.quantity * pi.unit_cost), 0) + p.tax_amount - p.discount_amount AS purchase_total
      FROM purchases p
      JOIN purchase_items pi ON pi.purchase_id = p.id
      WHERE p.status = 'received'
      GROUP BY p.id, p.supplier_id, p.tax_amount, p.discount_amount
    ),
    pur_paid AS (
      SELECT pa.purchase_id, SUM(pa.allocated_amount) AS paid_total
      FROM payment_allocations pa
      WHERE pa.purchase_id IS NOT NULL
      GROUP BY pa.purchase_id
    )
    SELECT
      sup.supplier_code,
      sup.supplier_name,
      sup.phone,
      COUNT(pt.purchase_id)::int AS invoice_count,
      ROUND(COALESCE(SUM(pt.purchase_total), 0), 2)::float8 AS total_purchases,
      ROUND(COALESCE(AVG(pt.purchase_total), 0), 2)::float8 AS average_invoice_value,
      ROUND(COALESCE(SUM(COALESCE(pp.paid_total, 0)), 0), 2)::float8 AS total_paid,
      ROUND(COALESCE(SUM(pt.purchase_total - COALESCE(pp.paid_total, 0)), 0), 2)::float8 AS outstanding_balance
    FROM suppliers sup
    LEFT JOIN pur_totals pt ON pt.supplier_id = sup.id
    LEFT JOIN pur_paid pp ON pp.purchase_id = pt.purchase_id
    WHERE ${supClause}
    GROUP BY sup.id, sup.supplier_code, sup.supplier_name, sup.phone
    ORDER BY total_purchases DESC
    LIMIT 5
    `,
    params
  );

  return {
    success: true,
    type: 'supplier_purchase_summary',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getSupplierPurchaseHistory(
  db,
  { supplier_code, supplier_name, date_from, date_to, limit = 20, offset = 0 } = {}
) {
  const search = supplier_code || supplier_name;
  if (!search || !String(search).trim()) {
    return { success: false, error: 'supplier_code or supplier_name is required.' };
  }

  const params = [];
  const supClause = buildSupplierFilter(search, params);
  const dateFilter = buildDateFilter('p', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    WITH pur_totals AS (
      SELECT
        p.id AS purchase_id,
        COALESCE(SUM(pi.quantity * pi.unit_cost), 0) + p.tax_amount - p.discount_amount AS purchase_total
      FROM purchases p
      LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
      GROUP BY p.id, p.tax_amount, p.discount_amount
    ),
    pur_paid AS (
      SELECT pa.purchase_id, SUM(pa.allocated_amount) AS paid_total
      FROM payment_allocations pa
      WHERE pa.purchase_id IS NOT NULL
      GROUP BY pa.purchase_id
    )
    SELECT
      sup.supplier_code,
      sup.supplier_name,
      p.purchase_number,
      TO_CHAR(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
      p.status,
      ROUND(pt.purchase_total, 2)::float8 AS purchase_amount,
      ROUND(COALESCE(pp.paid_total, 0), 2)::float8 AS paid_amount,
      ROUND(GREATEST(pt.purchase_total - COALESCE(pp.paid_total, 0), 0), 2)::float8 AS outstanding_amount
    FROM purchases p
    JOIN suppliers sup ON sup.id = p.supplier_id
    JOIN pur_totals pt ON pt.purchase_id = p.id
    LEFT JOIN pur_paid pp ON pp.purchase_id = p.id
    WHERE ${supClause} ${dateFilter}
    ORDER BY p.purchase_date DESC, p.purchase_number DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'supplier_purchase_history',
    currency: 'PKR',
    limit: safeLimit,
    offset: safeOffset,
    data: res.rows,
  };
}

export async function getSupplierPurchaseDetails(
  db,
  { supplier_code, supplier_name, purchase_number } = {}
) {
  if (purchase_number) {
    return getPurchaseInvoiceDetails(db, { purchase_number });
  }
  const history = await getSupplierPurchaseHistory(db, {
    supplier_code,
    supplier_name,
    limit: 1,
    offset: 0,
  });
  if (!history.success || history.data.length === 0) {
    return { success: true, type: 'supplier_purchase_details', data: null };
  }
  return getPurchaseInvoiceDetails(db, { purchase_number: history.data[0].purchase_number });
}

export async function getTopSuppliersByPurchase(db, { limit = 5, date_from, date_to } = {}) {
  const safeLimit = clampLimit(limit, 5, 20);
  const params = [];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);
  params.push(safeLimit);

  const res = await db.query(
    `
    WITH pur_totals AS (
      SELECT
        p.id AS purchase_id,
        p.supplier_id,
        COALESCE(SUM(pi.quantity * pi.unit_cost), 0) + p.tax_amount - p.discount_amount AS purchase_total
      FROM purchases p
      JOIN purchase_items pi ON pi.purchase_id = p.id
      WHERE p.status = 'received' ${dateFilter}
      GROUP BY p.id, p.supplier_id, p.tax_amount, p.discount_amount
    )
    SELECT
      sup.supplier_code,
      sup.supplier_name,
      sup.phone,
      sup.city,
      COUNT(pt.purchase_id)::int AS invoice_count,
      ROUND(SUM(pt.purchase_total), 2)::float8 AS total_purchases
    FROM pur_totals pt
    JOIN suppliers sup ON sup.id = pt.supplier_id
    GROUP BY sup.id, sup.supplier_code, sup.supplier_name, sup.phone, sup.city
    ORDER BY total_purchases DESC, invoice_count DESC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'top_suppliers_by_purchase',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getSupplierPurchasesByDateRange(
  db,
  { supplier_code, supplier_name, date_from, date_to } = {}
) {
  return getSupplierPurchaseHistory(db, {
    supplier_code,
    supplier_name,
    date_from,
    date_to,
    limit: 50,
    offset: 0,
  });
}

export async function searchPurchaseInvoice(db, { query, date_from, date_to, limit = 10 } = {}) {
  const trimmed = String(query || '').trim();
  const params = [];
  const clauses = [];

  if (trimmed) {
    params.push(trimmed, `%${trimmed}%`);
    clauses.push(
      `(p.purchase_number ILIKE $${params.length - 1} OR p.purchase_number ILIKE $${params.length} OR sup.supplier_code ILIKE $${params.length - 1} OR sup.supplier_name ILIKE $${params.length})`
    );
  }
  const dateFilter = buildDateFilter('p', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 10, 50);
  params.push(safeLimit);

  const whereSql =
    clauses.length > 0 ? `WHERE ${clauses.join(' AND ')} ${dateFilter}` : `WHERE 1=1 ${dateFilter}`;

  const res = await db.query(
    `
    SELECT
      p.purchase_number,
      TO_CHAR(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
      p.supplier_invoice_number,
      p.status,
      sup.supplier_code,
      sup.supplier_name,
      ROUND(COALESCE(SUM(pi.quantity * pi.unit_cost), 0) + p.tax_amount - p.discount_amount, 2)::float8 AS purchase_total
    FROM purchases p
    JOIN suppliers sup ON sup.id = p.supplier_id
    LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
    ${whereSql}
    GROUP BY p.id, p.purchase_number, p.purchase_date, p.supplier_invoice_number, p.status, sup.supplier_code, sup.supplier_name, p.tax_amount, p.discount_amount
    ORDER BY p.purchase_date DESC, p.purchase_number DESC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'search_purchase_invoice',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getPurchaseInvoiceDetails(db, { purchase_number } = {}) {
  const trimmed = String(purchase_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'purchase_number is required.' };
  }

  const headerRes = await db.query(
    `
    SELECT
      p.id,
      p.purchase_number,
      TO_CHAR(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
      p.supplier_invoice_number,
      p.discount_amount,
      p.tax_amount,
      p.status,
      p.notes,
      sup.supplier_code,
      sup.supplier_name,
      sup.phone AS supplier_phone,
      sup.city AS supplier_city
    FROM purchases p
    JOIN suppliers sup ON sup.id = p.supplier_id
    WHERE p.purchase_number ILIKE $1
    LIMIT 1
    `,
    [trimmed]
  );

  if (headerRes.rows.length === 0) {
    return { success: true, type: 'purchase_invoice_details', data: null };
  }

  const header = headerRes.rows[0];
  const itemsRes = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      pr.brand,
      pr.model_number,
      pi.quantity,
      pi.unit_cost::float8 AS unit_cost,
      ROUND(pi.quantity * pi.unit_cost, 2)::float8 AS line_total
    FROM purchase_items pi
    JOIN products pr ON pr.id = pi.product_id
    WHERE pi.purchase_id = $1
    ORDER BY pr.product_name ASC
    `,
    [header.id]
  );

  const itemsSubtotal = itemsRes.rows.reduce((sum, item) => sum + item.line_total, 0);
  const purchaseTotal = Number(
    (itemsSubtotal + Number(header.tax_amount) - Number(header.discount_amount)).toFixed(2)
  );

  return {
    success: true,
    type: 'purchase_invoice_details',
    currency: 'PKR',
    data: {
      purchase_number: header.purchase_number,
      purchase_date: header.purchase_date,
      supplier_invoice_number: header.supplier_invoice_number,
      status: header.status,
      supplier: {
        supplier_code: header.supplier_code,
        supplier_name: header.supplier_name,
        phone: header.supplier_phone,
        city: header.supplier_city,
      },
      items: itemsRes.rows,
      header_discount: Number(header.discount_amount),
      tax_amount: Number(header.tax_amount),
      purchase_total: purchaseTotal,
    },
  };
}

export async function getPurchaseInvoiceItems(db, { purchase_number } = {}) {
  const details = await getPurchaseInvoiceDetails(db, { purchase_number });
  if (!details.success) return details;
  return {
    success: true,
    type: 'purchase_invoice_items',
    purchase_number,
    currency: 'PKR',
    data: details.data ? details.data.items : [],
  };
}

export async function getPurchaseInvoicePaymentStatus(db, { purchase_number } = {}) {
  const trimmed = String(purchase_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'purchase_number is required.' };
  }

  const res = await db.query(
    `
    WITH pur AS (
      SELECT
        p.id,
        p.purchase_number,
        p.status,
        COALESCE(SUM(pi.quantity * pi.unit_cost), 0) + p.tax_amount - p.discount_amount AS purchase_total
      FROM purchases p
      LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
      WHERE p.purchase_number ILIKE $1
      GROUP BY p.id, p.purchase_number, p.status, p.tax_amount, p.discount_amount
    ),
    paid AS (
      SELECT pa.purchase_id, COALESCE(SUM(pa.allocated_amount), 0) AS paid_amount
      FROM payment_allocations pa
      WHERE pa.purchase_id IS NOT NULL
      GROUP BY pa.purchase_id
    )
    SELECT
      pur.purchase_number,
      pur.status AS purchase_status,
      ROUND(pur.purchase_total, 2)::float8 AS purchase_total,
      ROUND(COALESCE(paid.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(GREATEST(pur.purchase_total - COALESCE(paid.paid_amount, 0), 0), 2)::float8 AS outstanding_amount
    FROM pur
    LEFT JOIN paid ON paid.purchase_id = pur.id
    `,
    [trimmed]
  );

  const row = res.rows[0];
  if (!row) {
    return { success: true, type: 'purchase_invoice_payment_status', data: null };
  }

  const payment_status =
    row.outstanding_amount <= 0
      ? 'paid'
      : row.paid_amount > 0
      ? 'partially_paid'
      : 'unpaid';

  return {
    success: true,
    type: 'purchase_invoice_payment_status',
    currency: 'PKR',
    data: { ...row, payment_status },
  };
}

export async function getRecentPurchaseInvoices(
  db,
  { limit = 10, supplier_code, date_from, date_to } = {}
) {
  return searchPurchaseInvoice(db, {
    query: supplier_code || '',
    date_from,
    date_to,
    limit,
  });
}

export async function getProductPurchaseSummary(
  db,
  { product_code, product_name, date_from, date_to } = {}
) {
  const search = String(product_code || product_name || '').trim();
  if (!search) {
    return { success: false, error: 'product_code or product_name is required.' };
  }

  const params = [search, `%${search}%`];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      pr.brand,
      pr.model_number,
      COUNT(DISTINCT p.id)::int AS invoice_count,
      COALESCE(SUM(pi.quantity), 0)::int AS purchased_quantity,
      ROUND(COALESCE(SUM(pi.quantity * pi.unit_cost), 0), 2)::float8 AS total_purchases,
      ROUND(COALESCE(AVG(pi.unit_cost), 0), 2)::float8 AS average_unit_cost
    FROM products pr
    LEFT JOIN purchase_items pi ON pi.product_id = pr.id
    LEFT JOIN purchases p ON p.id = pi.purchase_id AND p.status = 'received' ${dateFilter}
    WHERE pr.product_code ILIKE $1 OR pr.product_name ILIKE $2 OR pr.model_number ILIKE $2
    GROUP BY pr.id, pr.product_code, pr.product_name, pr.brand, pr.model_number
    ORDER BY total_purchases DESC
    LIMIT 10
    `,
    params
  );

  return {
    success: true,
    type: 'product_purchase_summary',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getTopPurchasedProducts(
  db,
  { sort_by = 'purchase_amount', limit = 10, date_from, date_to } = {}
) {
  const safeLimit = clampLimit(limit, 10, 50);
  const orderCol = sort_by === 'quantity' ? 'purchased_quantity DESC' : 'total_purchases DESC';
  const params = [];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);
  params.push(safeLimit);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      pr.brand,
      pr.model_number,
      cat.category_name,
      COUNT(DISTINCT p.id)::int AS invoice_count,
      COALESCE(SUM(pi.quantity), 0)::int AS purchased_quantity,
      ROUND(COALESCE(SUM(pi.quantity * pi.unit_cost), 0), 2)::float8 AS total_purchases
    FROM purchase_items pi
    JOIN purchases p ON p.id = pi.purchase_id AND p.status = 'received' ${dateFilter}
    JOIN products pr ON pr.id = pi.product_id
    JOIN categories cat ON cat.id = pr.category_id
    GROUP BY pr.id, pr.product_code, pr.product_name, pr.brand, pr.model_number, cat.category_name
    ORDER BY ${orderCol}, pr.product_name ASC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'top_purchased_products',
    sort_by: sort_by === 'quantity' ? 'quantity' : 'purchase_amount',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getProductPurchaseHistory(
  db,
  { product_code, product_name, date_from, date_to, limit = 20, offset = 0 } = {}
) {
  const search = String(product_code || product_name || '').trim();
  if (!search) {
    return { success: false, error: 'product_code or product_name is required.' };
  }

  const params = [search, `%${search}%`];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      p.purchase_number,
      TO_CHAR(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
      sup.supplier_code,
      sup.supplier_name,
      pi.quantity,
      pi.unit_cost::float8 AS unit_cost,
      ROUND(pi.quantity * pi.unit_cost, 2)::float8 AS line_amount
    FROM purchase_items pi
    JOIN purchases p ON p.id = pi.purchase_id AND p.status = 'received' ${dateFilter}
    JOIN products pr ON pr.id = pi.product_id
    JOIN suppliers sup ON sup.id = p.supplier_id
    WHERE pr.product_code ILIKE $1 OR pr.product_name ILIKE $2
    ORDER BY p.purchase_date DESC, p.purchase_number DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'product_purchase_history',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getProductPurchasePriceHistory(
  db,
  { product_code, product_name, date_from, date_to } = {}
) {
  return getProductPurchaseHistory(db, {
    product_code,
    product_name,
    date_from,
    date_to,
    limit: 50,
    offset: 0,
  });
}

export async function getPurchaseBreakdown(
  db,
  {
    group_by = 'category',
    date_from,
    date_to,
    sort_by = 'purchase_amount',
    limit = 10,
    category,
    brand,
    model,
    product,
    supplier,
  } = {}
) {
  if (UNSUPPORTED_DIMENSIONS.has(group_by)) {
    return {
      success: false,
      supported: false,
      group_by,
      error: `Grouping by "${group_by}" is not supported by the current tenant schema. Supported dimensions: category, brand, model, product, supplier.`,
    };
  }

  const groupDef = BREAKDOWN_GROUP_ALLOWLIST[group_by];
  if (!groupDef) {
    return {
      success: false,
      error: `Invalid group_by "${group_by}". Allowed: category, brand, model, product, supplier.`,
    };
  }

  const params = [];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);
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
  if (supplier) {
    params.push(`%${String(supplier).trim()}%`);
    filters.push(`(sup.supplier_name ILIKE $${params.length} OR sup.supplier_code ILIKE $${params.length})`);
  }

  const extraWhere = filters.length ? ` AND ${filters.join(' AND ')}` : '';
  const sortMap = {
    purchase_amount: 'purchase_amount DESC',
    quantity: 'purchased_quantity DESC',
    invoice_count: 'invoice_count DESC',
  };
  const orderSql = sortMap[sort_by] || 'purchase_amount DESC';
  const safeLimit = clampLimit(limit, 10, 50);
  params.push(safeLimit);

  const res = await db.query(
    `
    SELECT
      ${groupDef.labelExpr} AS group_label,
      ${groupDef.codeExpr} AS group_code,
      ROUND(COALESCE(SUM(pi.quantity * pi.unit_cost), 0), 2)::float8 AS purchase_amount,
      COALESCE(SUM(pi.quantity), 0)::int AS purchased_quantity,
      COUNT(DISTINCT p.id)::int AS invoice_count
    FROM purchase_items pi
    JOIN purchases p ON p.id = pi.purchase_id AND p.status = 'received' ${dateFilter}
    JOIN products pr ON pr.id = pi.product_id
    JOIN categories cat ON cat.id = pr.category_id
    JOIN suppliers sup ON sup.id = p.supplier_id
    WHERE 1=1 ${extraWhere}
    GROUP BY ${groupDef.labelExpr}, ${groupDef.codeExpr}
    ORDER BY ${orderSql}, group_label ASC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'purchase_breakdown',
    group_by,
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getCategoryPurchaseSummary(db, { category, date_from, date_to } = {}) {
  return getPurchaseBreakdown(db, { group_by: 'category', category, date_from, date_to, limit: 25 });
}

export async function getBrandPurchaseSummary(db, { brand, date_from, date_to } = {}) {
  return getPurchaseBreakdown(db, { group_by: 'brand', brand, date_from, date_to, limit: 25 });
}

export async function getModelPurchaseSummary(db, { model_number, date_from, date_to } = {}) {
  return getPurchaseBreakdown(db, {
    group_by: 'model',
    model: model_number,
    date_from,
    date_to,
    limit: 25,
  });
}

export async function getTopPurchasedCategories(
  db,
  { sort_by = 'purchase_amount', limit = 10, date_from, date_to } = {}
) {
  return getPurchaseBreakdown(db, { group_by: 'category', sort_by, limit, date_from, date_to });
}

export async function getTopPurchasedModels(
  db,
  { sort_by = 'purchase_amount', limit = 10, date_from, date_to } = {}
) {
  return getPurchaseBreakdown(db, { group_by: 'model', sort_by, limit, date_from, date_to });
}

export async function comparePurchaseCategories(db, { categories = [], date_from, date_to } = {}) {
  const all = await getPurchaseBreakdown(db, { group_by: 'category', date_from, date_to, limit: 50 });
  if (!Array.isArray(categories) || categories.length === 0) return all;
  const needles = categories.map((c) => String(c).trim().toLowerCase());
  return {
    ...all,
    type: 'compare_purchase_categories',
    data: all.data.filter((row) =>
      needles.some(
        (n) =>
          row.group_label.toLowerCase().includes(n) ||
          row.group_code.toLowerCase().includes(n)
      )
    ),
  };
}

export async function comparePurchaseModels(db, { models = [], date_from, date_to } = {}) {
  const all = await getPurchaseBreakdown(db, { group_by: 'model', date_from, date_to, limit: 50 });
  if (!Array.isArray(models) || models.length === 0) return all;
  const needles = models.map((m) => String(m).trim().toLowerCase());
  return {
    ...all,
    type: 'compare_purchase_models',
    data: all.data.filter((row) =>
      needles.some(
        (n) =>
          row.group_label.toLowerCase().includes(n) ||
          row.group_code.toLowerCase().includes(n)
      )
    ),
  };
}

export async function getPurchaseByPaymentMethod(db, { date_from, date_to } = {}) {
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
    WHERE p.payment_direction = 'outbound'
      AND pa.purchase_id IS NOT NULL ${extraWhere}
    GROUP BY p.payment_method
    ORDER BY total_amount DESC
    `,
    params
  );

  return {
    success: true,
    type: 'purchase_by_payment_method',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getPurchaseDiscountSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);

  const res = await db.query(
    `
    SELECT
      sup.supplier_code,
      sup.supplier_name,
      COUNT(p.id)::int AS invoice_count,
      ROUND(COALESCE(SUM(p.discount_amount), 0), 2)::float8 AS total_discounts
    FROM purchases p
    JOIN suppliers sup ON sup.id = p.supplier_id
    WHERE p.status = 'received' ${dateFilter}
    GROUP BY sup.id, sup.supplier_code, sup.supplier_name
    HAVING COALESCE(SUM(p.discount_amount), 0) > 0
    ORDER BY total_discounts DESC
    `,
    params
  );

  return {
    success: true,
    type: 'purchase_discount_summary',
    currency: 'PKR',
    data: res.rows,
  };
}

export async function getPurchaseCostComparison(db, { product_code, product_name, date_from, date_to } = {}) {
  const search = String(product_code || product_name || '').trim();
  if (!search) {
    return { success: false, error: 'product_code or product_name is required.' };
  }

  const params = [search, `%${search}%`];
  const dateFilter = buildDateFilter('p', date_from, date_to, params);

  const res = await db.query(
    `
    SELECT
      pr.product_code,
      pr.product_name,
      sup.supplier_code,
      sup.supplier_name,
      COUNT(DISTINCT p.id)::int AS invoice_count,
      COALESCE(SUM(pi.quantity), 0)::int AS total_quantity,
      ROUND(MIN(pi.unit_cost), 2)::float8 AS min_unit_cost,
      ROUND(MAX(pi.unit_cost), 2)::float8 AS max_unit_cost,
      ROUND(AVG(pi.unit_cost), 2)::float8 AS avg_unit_cost
    FROM purchase_items pi
    JOIN purchases p ON p.id = pi.purchase_id AND p.status = 'received' ${dateFilter}
    JOIN products pr ON pr.id = pi.product_id
    JOIN suppliers sup ON sup.id = p.supplier_id
    WHERE pr.product_code ILIKE $1 OR pr.product_name ILIKE $2
    GROUP BY pr.product_code, pr.product_name, sup.supplier_code, sup.supplier_name
    ORDER BY avg_unit_cost ASC
    `,
    params
  );

  return {
    success: true,
    type: 'purchase_cost_comparison',
    currency: 'PKR',
    data: res.rows,
  };
}
