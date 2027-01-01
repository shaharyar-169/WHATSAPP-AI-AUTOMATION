/**
 * Tenant-scoped Read-Only Installment Service (RAOSONS only).
 * All overdue & balance calculations are derived dynamically from
 * installment_schedule.due_date, installment_schedule.due_amount, and installment_payments.paid_amount.
 * Uses Pakistan business date: (NOW() AT TIME ZONE 'Asia/Karachi')::date.
 */

const PK_TODAY = "(NOW() AT TIME ZONE 'Asia/Karachi')::date";

function clampLimit(limit, defaultVal = 20, maxVal = 50) {
  const parsed = Number.parseInt(limit, 10);
  if (!Number.isFinite(parsed)) return defaultVal;
  return Math.min(Math.max(parsed, 1), maxVal);
}

function clampOffset(offset) {
  const parsed = Number.parseInt(offset, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function buildCustomerWhere(customerCode, customerName, params) {
  const search = String(customerCode || customerName || '').trim();
  if (!search) return null;
  params.push(search, `%${search}%`);
  return `(c.customer_code ILIKE $${params.length - 1} OR c.full_name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`;
}

// 1. get_installment_summary
export async function getInstallmentSummary(db) {
  const contractRes = await db.query(`
    SELECT
      COUNT(*)::int AS total_contracts,
      COUNT(*) FILTER (WHERE status = 'active')::int AS active_contracts,
      COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_contracts,
      ROUND(COALESCE(SUM(total_invoice_amount), 0), 2)::float8 AS total_invoice_amount,
      ROUND(COALESCE(SUM(down_payment_amount), 0), 2)::float8 AS total_down_payments,
      ROUND(COALESCE(SUM(financed_amount), 0), 2)::float8 AS total_financed_amount
    FROM installment_contracts
  `);

  const schedRes = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      ROUND(COALESCE(SUM(sch.due_amount), 0), 2)::float8 AS total_scheduled_amount,
      ROUND(COALESCE(SUM(COALESCE(ps.paid_amount, 0)), 0), 2)::float8 AS total_collected_amount,
      ROUND(COALESCE(SUM(GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0)), 0), 2)::float8 AS outstanding_installment_amount,
      ROUND(COALESCE(SUM(
        CASE
          WHEN sch.due_date < ${PK_TODAY} AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
          THEN (sch.due_amount - COALESCE(ps.paid_amount, 0))
          ELSE 0
        END
      ), 0), 2)::float8 AS overdue_amount,
      COUNT(DISTINCT CASE
        WHEN sch.due_date < ${PK_TODAY} AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
        THEN sch.contract_id
      END)::int AS overdue_contract_count
    FROM installment_schedule sch
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
  `);

  return {
    success: true,
    type: 'installment_summary',
    currency: 'PKR',
    data: {
      ...contractRes.rows[0],
      ...schedRes.rows[0],
    },
  };
}

// 2. get_installment_customer_count
export async function getInstallmentCustomerCount(db) {
  const res = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    ),
    overdue_contracts AS (
      SELECT DISTINCT sch.contract_id
      FROM installment_schedule sch
      LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
      WHERE sch.due_date < ${PK_TODAY}
        AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    )
    SELECT
      COUNT(DISTINCT ic.customer_id)::int AS total_installment_customers,
      COUNT(DISTINCT ic.customer_id) FILTER (WHERE ic.status = 'active')::int AS active_installment_customers,
      COUNT(DISTINCT ic.customer_id) FILTER (WHERE oc.contract_id IS NOT NULL)::int AS customers_with_overdue_installments
    FROM installment_contracts ic
    LEFT JOIN overdue_contracts oc ON oc.contract_id = ic.id
  `);

  return {
    success: true,
    type: 'installment_customer_count',
    data: res.rows[0],
  };
}

// 3. get_installment_collection_summary
export async function getInstallmentCollectionSummary(db, { date_from, date_to } = {}) {
  const params = [];
  const clauses = [];
  if (date_from) {
    params.push(date_from);
    clauses.push(`ip.payment_date >= $${params.length}::date`);
  }
  if (date_to) {
    params.push(date_to);
    clauses.push(`ip.payment_date <= $${params.length}::date`);
  }
  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  const res = await db.query(
    `
    SELECT
      COUNT(*)::int AS transaction_count,
      ROUND(COALESCE(SUM(ip.paid_amount), 0), 2)::float8 AS total_collected_amount
    FROM installment_payments ip
    ${whereSql}
    `,
    params
  );

  const byMethodRes = await db.query(
    `
    SELECT
      ip.payment_method,
      COUNT(*)::int AS transaction_count,
      ROUND(COALESCE(SUM(ip.paid_amount), 0), 2)::float8 AS collected_amount
    FROM installment_payments ip
    ${whereSql}
    GROUP BY ip.payment_method
    ORDER BY collected_amount DESC
    `,
    params
  );

  return {
    success: true,
    type: 'installment_collection_summary',
    currency: 'PKR',
    data: {
      ...res.rows[0],
      by_payment_method: byMethodRes.rows,
    },
  };
}

// 4. get_installment_overdue_summary
export async function getInstallmentOverdueSummary(db) {
  const aging = await getOverdueInstallmentsByAging(db);
  const summaryRes = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      COUNT(*)::int AS overdue_installment_count,
      COUNT(DISTINCT ic.customer_id)::int AS affected_customer_count,
      COUNT(DISTINCT ic.id)::int AS affected_contract_count,
      ROUND(COALESCE(SUM(sch.due_amount - COALESCE(ps.paid_amount, 0)), 0), 2)::float8 AS total_overdue_amount
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE sch.due_date < ${PK_TODAY}
      AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
  `);

  return {
    success: true,
    type: 'installment_overdue_summary',
    currency: 'PKR',
    data: {
      ...summaryRes.rows[0],
      aging_breakdown: aging.data,
    },
  };
}

// 5. get_customer_installment_summary
export async function getCustomerInstallmentSummary(db, { customer_code, customer_name } = {}) {
  const params = [];
  const custWhere = buildCustomerWhere(customer_code, customer_name, params);
  if (!custWhere) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      COUNT(DISTINCT ic.id)::int AS total_contracts,
      ROUND(COALESCE(SUM(sch.due_amount), 0), 2)::float8 AS total_scheduled_amount,
      ROUND(COALESCE(SUM(COALESCE(ps.paid_amount, 0)), 0), 2)::float8 AS total_paid,
      ROUND(COALESCE(SUM(GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0)), 0), 2)::float8 AS remaining_balance,
      ROUND(COALESCE(SUM(
        CASE
          WHEN sch.due_date < ${PK_TODAY} AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
          THEN (sch.due_amount - COALESCE(ps.paid_amount, 0))
          ELSE 0
        END
      ), 0), 2)::float8 AS overdue_balance,
      TO_CHAR(MIN(
        CASE
          WHEN sch.due_date >= ${PK_TODAY} AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
          THEN sch.due_date
        END
      ), 'YYYY-MM-DD') AS next_due_date
    FROM customers c
    JOIN installment_contracts ic ON ic.customer_id = c.id
    JOIN installment_schedule sch ON sch.contract_id = ic.id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE ${custWhere}
    GROUP BY c.id, c.customer_code, c.full_name, c.phone
    LIMIT 5
    `,
    params
  );

  return {
    success: true,
    type: 'customer_installment_summary',
    currency: 'PKR',
    data: res.rows,
  };
}

// 6. get_customer_installment_history
export async function getCustomerInstallmentHistory(
  db,
  { customer_code, customer_name, limit = 20, offset = 0 } = {}
) {
  const params = [];
  const custWhere = buildCustomerWhere(customer_code, customer_name, params);
  if (!custWhere) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    ),
    contract_sched AS (
      SELECT
        sch.contract_id,
        COUNT(*)::int AS installment_count,
        COALESCE(SUM(COALESCE(ps.paid_amount, 0)), 0) AS paid_amount,
        COALESCE(SUM(GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0)), 0) AS remaining_amount
      FROM installment_schedule sch
      LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
      GROUP BY sch.contract_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      ic.contract_number,
      TO_CHAR(ic.contract_date, 'YYYY-MM-DD') AS contract_date,
      ic.total_invoice_amount::float8 AS total_contract_amount,
      ic.down_payment_amount::float8 AS down_payment_amount,
      cs.installment_count,
      ROUND(cs.paid_amount, 2)::float8 AS paid_amount,
      ROUND(cs.remaining_amount, 2)::float8 AS remaining_amount,
      ic.status AS contract_status
    FROM installment_contracts ic
    JOIN customers c ON c.id = ic.customer_id
    JOIN contract_sched cs ON cs.contract_id = ic.id
    WHERE ${custWhere}
    ORDER BY ic.contract_date DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'customer_installment_history',
    currency: 'PKR',
    data: res.rows,
  };
}

// 7. get_customer_installment_schedule
export async function getCustomerInstallmentSchedule(db, { customer_code, customer_name } = {}) {
  const params = [];
  const custWhere = buildCustomerWhere(customer_code, customer_name, params);
  if (!custWhere) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS scheduled_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0), 2)::float8 AS remaining_amount,
      CASE
        WHEN GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0) <= 0 THEN 'paid'
        WHEN sch.due_date < ${PK_TODAY} THEN 'overdue'
        WHEN COALESCE(ps.paid_amount, 0) > 0 THEN 'partially_paid'
        ELSE 'pending'
      END AS computed_status
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE ${custWhere}
    ORDER BY ic.contract_number ASC, sch.installment_number ASC
    LIMIT 60
    `,
    params
  );

  return {
    success: true,
    type: 'customer_installment_schedule',
    currency: 'PKR',
    data: res.rows,
  };
}

// 8. get_customer_overdue_installments
export async function getCustomerOverdueInstallments(db, { customer_code, customer_name } = {}) {
  const params = [];
  const custWhere = buildCustomerWhere(customer_code, customer_name, params);
  if (!custWhere) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS original_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(sch.due_amount - COALESCE(ps.paid_amount, 0), 2)::float8 AS remaining_amount,
      (${PK_TODAY} - sch.due_date)::int AS days_overdue
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE ${custWhere}
      AND sch.due_date < ${PK_TODAY}
      AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    ORDER BY sch.due_date ASC
    `,
    params
  );

  return {
    success: true,
    type: 'customer_overdue_installments',
    currency: 'PKR',
    data: res.rows,
  };
}

// 9. get_overdue_customers
export async function getOverdueCustomers(db, { search, limit = 20, offset = 0 } = {}) {
  const params = [];
  let searchClause = '';
  if (search && String(search).trim()) {
    const s = String(search).trim();
    params.push(s, `%${s}%`);
    searchClause = ` AND (c.customer_code ILIKE $${params.length - 1} OR c.full_name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`;
  }
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      c.address,
      c.city,
      COUNT(sch.id)::int AS overdue_installment_count,
      ROUND(SUM(sch.due_amount - COALESCE(ps.paid_amount, 0)), 2)::float8 AS total_overdue_amount,
      TO_CHAR(MIN(sch.due_date), 'YYYY-MM-DD') AS oldest_overdue_date,
      (${PK_TODAY} - MIN(sch.due_date))::int AS max_days_overdue
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE sch.due_date < ${PK_TODAY}
      AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
      ${searchClause}
    GROUP BY c.id, c.customer_code, c.full_name, c.phone, c.address, c.city
    ORDER BY total_overdue_amount DESC, oldest_overdue_date ASC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'overdue_customers',
    currency: 'PKR',
    data: res.rows,
  };
}

// 10. get_overdue_installments_by_aging
export async function getOverdueInstallmentsByAging(db) {
  const res = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    ),
    overdue_items AS (
      SELECT
        ic.customer_id,
        c.customer_code,
        c.full_name,
        c.phone,
        sch.id AS schedule_id,
        (sch.due_amount - COALESCE(ps.paid_amount, 0)) AS remaining_amount,
        (${PK_TODAY} - sch.due_date)::int AS days_overdue
      FROM installment_schedule sch
      JOIN installment_contracts ic ON ic.id = sch.contract_id
      JOIN customers c ON c.id = ic.customer_id
      LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
      WHERE sch.due_date < ${PK_TODAY}
        AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    ),
    bucketed AS (
      SELECT
        *,
        CASE
          WHEN days_overdue BETWEEN 1 AND 30 THEN '1_month_overdue'
          WHEN days_overdue BETWEEN 31 AND 60 THEN '2_months_overdue'
          WHEN days_overdue BETWEEN 61 AND 90 THEN '3_months_overdue'
          ELSE 'more_than_3_months_overdue'
        END AS aging_bucket
      FROM overdue_items
    )
    SELECT
      aging_bucket,
      COUNT(DISTINCT customer_id)::int AS customer_count,
      COUNT(schedule_id)::int AS installment_count,
      ROUND(COALESCE(SUM(remaining_amount), 0), 2)::float8 AS total_overdue_amount,
      JSON_AGG(DISTINCT JSONB_BUILD_OBJECT('customer_code', customer_code, 'full_name', full_name, 'phone', phone)) AS customers
    FROM bucketed
    GROUP BY aging_bucket
    ORDER BY
      CASE aging_bucket
        WHEN '1_month_overdue' THEN 1
        WHEN '2_months_overdue' THEN 2
        WHEN '3_months_overdue' THEN 3
        ELSE 4
      END
  `);

  return {
    success: true,
    type: 'overdue_installments_by_aging',
    currency: 'PKR',
    aging_rule:
      'Mutually exclusive buckets based on days_overdue = (Asia/Karachi today - due_date): 1-30 days (1_month_overdue), 31-60 days (2_months_overdue), 61-90 days (3_months_overdue), >90 days (more_than_3_months_overdue).',
    data: res.rows,
  };
}

// 11. get_customers_overdue_last_month
export async function getCustomersOverdueLastMonth(db) {
  const res = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      c.address,
      ic.contract_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS due_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(sch.due_amount - COALESCE(ps.paid_amount, 0), 2)::float8 AS outstanding_amount
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE date_trunc('month', sch.due_date) = date_trunc('month', ${PK_TODAY} - INTERVAL '1 month')
      AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    ORDER BY sch.due_date ASC
  `);

  return {
    success: true,
    type: 'customers_overdue_last_month',
    currency: 'PKR',
    data: res.rows,
  };
}

// 12. get_installment_due_dates
export async function getInstallmentDueDates(db, { period = 'this_month', date_from, date_to } = {}) {
  const params = [];
  let dateClause;

  if (date_from && date_to) {
    params.push(date_from, date_to);
    dateClause = `sch.due_date BETWEEN $1::date AND $2::date`;
  } else if (period === 'today') {
    dateClause = `sch.due_date = ${PK_TODAY}`;
  } else if (period === 'this_week') {
    dateClause = `sch.due_date BETWEEN ${PK_TODAY} AND (${PK_TODAY} + 7)`;
  } else {
    dateClause = `date_trunc('month', sch.due_date) = date_trunc('month', ${PK_TODAY})`;
  }

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS due_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(sch.due_amount - COALESCE(ps.paid_amount, 0), 2)::float8 AS remaining_amount
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE ${dateClause}
      AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    ORDER BY sch.due_date ASC
    `,
    params
  );

  return {
    success: true,
    type: 'installment_due_dates',
    period,
    currency: 'PKR',
    data: res.rows,
  };
}

// 13. get_installment_default_summary
export async function getInstallmentDefaultSummary(db) {
  const res = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    ),
    long_overdue AS (
      SELECT
        ic.id AS contract_id,
        ic.customer_id,
        ic.contract_number,
        (sch.due_amount - COALESCE(ps.paid_amount, 0)) AS remaining_amount,
        (${PK_TODAY} - sch.due_date)::int AS days_overdue
      FROM installment_schedule sch
      JOIN installment_contracts ic ON ic.id = sch.contract_id
      LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
      WHERE (${PK_TODAY} - sch.due_date) > 90
        AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      COUNT(DISTINCT lo.contract_id)::int AS overdue_contract_count,
      ROUND(SUM(lo.remaining_amount), 2)::float8 AS long_overdue_balance,
      MAX(lo.days_overdue)::int AS max_days_overdue
    FROM long_overdue lo
    JOIN customers c ON c.id = lo.customer_id
    GROUP BY c.id, c.customer_code, c.full_name, c.phone
    ORDER BY long_overdue_balance DESC
  `);

  return {
    success: true,
    type: 'installment_default_summary',
    rule: 'Derived long-overdue risk: customers with >= 1 installment overdue by > 90 days.',
    currency: 'PKR',
    data: res.rows,
  };
}

// 14. get_installment_payment_history
export async function getInstallmentPaymentHistory(
  db,
  { customer_code, customer_name, limit = 20, offset = 0 } = {}
) {
  const params = [];
  const custWhere = buildCustomerWhere(customer_code, customer_name, params);
  if (!custWhere) {
    return { success: false, error: 'customer_code or customer_name is required.' };
  }
  const safeLimit = clampLimit(limit, 20, 50);
  const safeOffset = clampOffset(offset);
  params.push(safeLimit, safeOffset);

  const res = await db.query(
    `
    SELECT
      c.customer_code,
      c.full_name,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(ip.payment_date, 'YYYY-MM-DD') AS payment_date,
      ip.paid_amount::float8 AS paid_amount,
      ip.payment_method,
      ip.receipt_number
    FROM installment_payments ip
    JOIN installment_schedule sch ON sch.id = ip.schedule_id
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    WHERE ${custWhere}
    ORDER BY ip.payment_date DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'installment_payment_history',
    currency: 'PKR',
    data: res.rows,
  };
}

// 15. get_installment_payment_details
export async function getInstallmentPaymentDetails(db, { receipt_number } = {}) {
  const trimmed = String(receipt_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'receipt_number is required.' };
  }

  const res = await db.query(
    `
    SELECT
      ip.receipt_number,
      TO_CHAR(ip.payment_date, 'YYYY-MM-DD') AS payment_date,
      ip.paid_amount::float8 AS paid_amount,
      ip.payment_method,
      ip.notes,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      c.customer_code,
      c.full_name,
      c.phone
    FROM installment_payments ip
    JOIN installment_schedule sch ON sch.id = ip.schedule_id
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    WHERE ip.receipt_number ILIKE $1
    LIMIT 1
    `,
    [trimmed]
  );

  return {
    success: true,
    type: 'installment_payment_details',
    currency: 'PKR',
    data: res.rows[0] || null,
  };
}

// 16. get_installment_collection_by_date_range
export async function getInstallmentCollectionByDateRange(db, { date_from, date_to, group_by } = {}) {
  const summary = await getInstallmentCollectionSummary(db, { date_from, date_to });
  if (group_by === 'day' || group_by === 'month') {
    const params = [];
    const clauses = [];
    if (date_from) {
      params.push(date_from);
      clauses.push(`ip.payment_date >= $${params.length}::date`);
    }
    if (date_to) {
      params.push(date_to);
      clauses.push(`ip.payment_date <= $${params.length}::date`);
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const unit = group_by === 'day' ? 'day' : 'month';

    const breakdownRes = await db.query(
      `
      SELECT
        TO_CHAR(DATE_TRUNC('${unit}', ip.payment_date), 'YYYY-MM-DD') AS period_start,
        COUNT(*)::int AS transaction_count,
        ROUND(COALESCE(SUM(ip.paid_amount), 0), 2)::float8 AS collected_amount
      FROM installment_payments ip
      ${whereSql}
      GROUP BY DATE_TRUNC('${unit}', ip.payment_date)
      ORDER BY DATE_TRUNC('${unit}', ip.payment_date) ASC
      `,
      params
    );

    return {
      ...summary,
      type: 'installment_collection_by_date_range',
      group_by: unit,
      breakdown: breakdownRes.rows,
    };
  }

  return { ...summary, type: 'installment_collection_by_date_range' };
}

// 17. get_pending_installment_payments
export async function getPendingInstallmentPayments(db, { limit = 25, offset = 0 } = {}) {
  const safeLimit = clampLimit(limit, 25, 50);
  const safeOffset = clampOffset(offset);

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS scheduled_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(sch.due_amount - COALESCE(ps.paid_amount, 0), 2)::float8 AS remaining_amount
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    ORDER BY sch.due_date ASC
    LIMIT $1 OFFSET $2
    `,
    [safeLimit, safeOffset]
  );

  return {
    success: true,
    type: 'pending_installment_payments',
    currency: 'PKR',
    data: res.rows,
  };
}

// 18. search_installment_contract
export async function searchInstallmentContract(db, { query, limit = 10 } = {}) {
  const trimmed = String(query || '').trim();
  const safeLimit = clampLimit(limit, 10, 50);
  const params = [];
  let whereSql = '';

  if (trimmed) {
    params.push(trimmed, `%${trimmed}%`);
    whereSql = `WHERE ic.contract_number ILIKE $1 OR ic.contract_number ILIKE $2 OR c.customer_code ILIKE $1 OR c.full_name ILIKE $2`;
  }
  params.push(safeLimit);

  const res = await db.query(
    `
    SELECT
      ic.contract_number,
      TO_CHAR(ic.contract_date, 'YYYY-MM-DD') AS contract_date,
      ic.total_invoice_amount::float8 AS total_amount,
      ic.down_payment_amount::float8 AS down_payment_amount,
      ic.duration_count AS installment_count,
      ic.status,
      c.customer_code,
      c.full_name
    FROM installment_contracts ic
    JOIN customers c ON c.id = ic.customer_id
    ${whereSql}
    ORDER BY ic.contract_date DESC
    LIMIT $${params.length}
    `,
    params
  );

  return {
    success: true,
    type: 'search_installment_contract',
    currency: 'PKR',
    data: res.rows,
  };
}

// 19. get_installment_contract_details
export async function getInstallmentContractDetails(db, { contract_number } = {}) {
  const trimmed = String(contract_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'contract_number is required.' };
  }

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    ),
    sched_agg AS (
      SELECT
        sch.contract_id,
        ROUND(COALESCE(SUM(COALESCE(ps.paid_amount, 0)), 0), 2)::float8 AS paid_amount,
        ROUND(COALESCE(SUM(GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0)), 0), 2)::float8 AS remaining_amount
      FROM installment_schedule sch
      LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
      GROUP BY sch.contract_id
    )
    SELECT
      ic.contract_number,
      TO_CHAR(ic.contract_date, 'YYYY-MM-DD') AS contract_date,
      TO_CHAR(ic.start_date, 'YYYY-MM-DD') AS start_date,
      ic.total_invoice_amount::float8 AS total_amount,
      ic.down_payment_amount::float8 AS advance_payment,
      ic.financed_amount::float8 AS financed_amount,
      ic.frequency,
      ic.duration_count AS installment_count,
      ic.status,
      sa.paid_amount,
      sa.remaining_amount,
      s.invoice_number AS linked_invoice_number,
      ip.plan_name,
      c.customer_code,
      c.full_name AS customer_name,
      c.phone AS customer_phone
    FROM installment_contracts ic
    JOIN customers c ON c.id = ic.customer_id
    JOIN sales s ON s.id = ic.sale_id
    LEFT JOIN installment_plans ip ON ip.id = ic.plan_id
    LEFT JOIN sched_agg sa ON sa.contract_id = ic.id
    WHERE ic.contract_number ILIKE $1
    LIMIT 1
    `,
    [trimmed]
  );

  return {
    success: true,
    type: 'installment_contract_details',
    currency: 'PKR',
    data: res.rows[0] || null,
  };
}

// 20. get_installment_contract_schedule
export async function getInstallmentContractSchedule(db, { contract_number } = {}) {
  const trimmed = String(contract_number || '').trim();
  if (!trimmed) {
    return { success: false, error: 'contract_number is required.' };
  }

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS scheduled_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0), 2)::float8 AS remaining_amount,
      CASE
        WHEN GREATEST(sch.due_amount - COALESCE(ps.paid_amount, 0), 0) <= 0 THEN 'paid'
        WHEN sch.due_date < ${PK_TODAY} THEN 'overdue'
        WHEN COALESCE(ps.paid_amount, 0) > 0 THEN 'partially_paid'
        ELSE 'pending'
      END AS status
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE ic.contract_number ILIKE $1
    ORDER BY sch.installment_number ASC
    `,
    [trimmed]
  );

  return {
    success: true,
    type: 'installment_contract_schedule',
    contract_number: trimmed,
    currency: 'PKR',
    data: res.rows,
  };
}

// 21. get_upcoming_installment_dues
export async function getUpcomingInstallmentDues(db, { days = 30 } = {}) {
  const parsed = Number.parseInt(days, 10);
  const safeDays = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), 365) : 30;

  const res = await db.query(
    `
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    )
    SELECT
      c.customer_code,
      c.full_name,
      c.phone,
      ic.contract_number,
      sch.installment_number,
      TO_CHAR(sch.due_date, 'YYYY-MM-DD') AS due_date,
      sch.due_amount::float8 AS due_amount,
      ROUND(COALESCE(ps.paid_amount, 0), 2)::float8 AS paid_amount,
      ROUND(sch.due_amount - COALESCE(ps.paid_amount, 0), 2)::float8 AS remaining_amount
    FROM installment_schedule sch
    JOIN installment_contracts ic ON ic.id = sch.contract_id
    JOIN customers c ON c.id = ic.customer_id
    LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
    WHERE sch.due_date BETWEEN ${PK_TODAY} AND (${PK_TODAY} + ($1 * INTERVAL '1 day'))
      AND (sch.due_amount - COALESCE(ps.paid_amount, 0)) > 0
    ORDER BY sch.due_date ASC
    `,
    [safeDays]
  );

  return {
    success: true,
    type: 'upcoming_installment_dues',
    days: safeDays,
    currency: 'PKR',
    data: res.rows,
  };
}

// 22. get_installment_completion_summary
export async function getInstallmentCompletionSummary(db) {
  const res = await db.query(`
    WITH paid_per_sched AS (
      SELECT schedule_id, COALESCE(SUM(paid_amount), 0) AS paid_amount
      FROM installment_payments
      GROUP BY schedule_id
    ),
    completed_agg AS (
      SELECT
        ic.id,
        ic.contract_number,
        ic.total_invoice_amount,
        ic.down_payment_amount,
        c.customer_code,
        c.full_name,
        COALESCE(SUM(COALESCE(ps.paid_amount, 0)), 0) AS installment_collected
      FROM installment_contracts ic
      JOIN customers c ON c.id = ic.customer_id
      LEFT JOIN installment_schedule sch ON sch.contract_id = ic.id
      LEFT JOIN paid_per_sched ps ON ps.schedule_id = sch.id
      WHERE ic.status = 'completed'
      GROUP BY ic.id, ic.contract_number, ic.total_invoice_amount, ic.down_payment_amount, c.customer_code, c.full_name
    )
    SELECT
      contract_number,
      customer_code,
      full_name,
      total_invoice_amount::float8 AS total_invoice_amount,
      down_payment_amount::float8 AS down_payment_amount,
      ROUND(installment_collected, 2)::float8 AS installment_collected
    FROM completed_agg
    ORDER BY contract_number ASC
  `);

  const totalCollected = res.rows.reduce((sum, r) => sum + r.installment_collected, 0);
  return {
    success: true,
    type: 'installment_completion_summary',
    currency: 'PKR',
    data: {
      completed_contract_count: res.rows.length,
      total_installment_collected: Number(totalCollected.toFixed(2)),
      contracts: res.rows,
    },
  };
}
