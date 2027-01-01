/**
 * Tenant-scoped customer query service.
 * All queries run against the validated tenant database pool (`db`).
 */

export async function getCustomerCount(db) {
  const result = await db.query(`
    SELECT
      COUNT(*)::int AS total_customers,
      COUNT(*) FILTER (WHERE status = 'active')::int AS active_customers,
      COUNT(*) FILTER (WHERE status = 'inactive')::int AS inactive_customers,
      COUNT(*) FILTER (WHERE status = 'blocked')::int AS blocked_customers
    FROM customers
  `);

  const row = result.rows[0] || {};
  return {
    totalCustomers: row.total_customers ?? 0,
    activeCustomers: row.active_customers ?? 0,
    inactiveCustomers: row.inactive_customers ?? 0,
    blockedCustomers: row.blocked_customers ?? 0,
  };
}

export async function getTopCustomers(db, limit = 5) {
  const parsed = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), 5) : 5;

  const result = await db.query(
    `
    WITH sale_totals AS (
      SELECT
        s.id AS sale_id,
        s.customer_id,
        COALESCE(SUM((si.quantity * si.unit_price) - si.discount_amount), 0)
          + s.tax_amount - s.discount_amount AS invoice_total
      FROM sales s
      JOIN sale_items si ON si.sale_id = s.id
      WHERE s.status = 'completed'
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
    ORDER BY total_sales DESC, invoice_count DESC, c.full_name ASC
    LIMIT $1
    `,
    [safeLimit]
  );

  return {
    limit: safeLimit,
    currency: 'PKR',
    customers: result.rows.map((row) => ({
      customerCode: row.customer_code,
      fullName: row.full_name,
      phone: row.phone,
      city: row.city,
      invoiceCount: row.invoice_count,
      totalSales: row.total_sales,
    })),
  };
}

export async function searchCustomer(db, searchTerm) {
  const trimmed = typeof searchTerm === 'string' ? searchTerm.trim() : '';
  if (!trimmed) {
    return {
      query: '',
      matchCount: 0,
      customers: [],
    };
  }

  const likePattern = `%${trimmed}%`;
  const result = await db.query(
    `
    SELECT
      customer_code,
      full_name,
      phone,
      email,
      address,
      city,
      status
    FROM customers
    WHERE customer_code ILIKE $1
       OR full_name ILIKE $2
       OR phone ILIKE $2
    ORDER BY
      CASE WHEN customer_code ILIKE $1 THEN 0 ELSE 1 END,
      full_name ASC
    LIMIT 10
    `,
    [trimmed, likePattern]
  );

  return {
    query: trimmed,
    matchCount: result.rows.length,
    customers: result.rows.map((row) => ({
      customerCode: row.customer_code,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      city: row.city,
      status: row.status,
    })),
  };
}

export async function getAllCustomers(
  db,
  { status = null, city = null, search = null, limit = 50, offset = 0 } = {}
) {
  const parsedLimit = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), 100)
    : 50;

  const parsedOffset = Number.parseInt(offset, 10);
  const safeOffset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;

  const conditions = [];
  const params = [];

  const cleanStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
  if (cleanStatus && cleanStatus !== 'all') {
    params.push(cleanStatus);
    conditions.push(`LOWER(status) = $${params.length}`);
  }

  const cleanCity = typeof city === 'string' ? city.trim() : '';
  if (cleanCity) {
    params.push(`%${cleanCity}%`);
    conditions.push(`city ILIKE $${params.length}`);
  }

  const cleanSearch = typeof search === 'string' ? search.trim() : '';
  if (cleanSearch) {
    params.push(`%${cleanSearch}%`);
    conditions.push(
      `(customer_code ILIKE $${params.length} OR full_name ILIKE $${params.length} OR phone ILIKE $${params.length} OR email ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total_count FROM customers ${whereClause}`,
    params
  );
  const totalCount = countRes.rows[0]?.total_count ?? 0;

  const dataParams = [...params, safeLimit, safeOffset];
  const dataRes = await db.query(
    `
    SELECT
      id,
      customer_code,
      full_name,
      phone,
      email,
      address,
      city,
      status,
      notes,
      created_at
    FROM customers
    ${whereClause}
    ORDER BY customer_code ASC, full_name ASC
    LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}
    `,
    dataParams
  );

  const customers = dataRes.rows.map((row) => ({
    id: row.id,
    customerCode: row.customer_code,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
  }));

  const hasMore = safeOffset + customers.length < totalCount;

  return {
    totalCount,
    returnedCount: customers.length,
    limit: safeLimit,
    offset: safeOffset,
    hasMore,
    nextOffset: hasMore ? safeOffset + customers.length : null,
    filters: {
      status: cleanStatus && cleanStatus !== 'all' ? cleanStatus : null,
      city: cleanCity || null,
      search: cleanSearch || null,
    },
    customers,
  };
}
