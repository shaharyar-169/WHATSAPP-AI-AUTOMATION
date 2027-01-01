import { query } from '../../config/platformDatabase.js';

export async function getAllTenantDatabases() {
  const result = await query(
    `SELECT td.id, td.business_id, td.database_name, td.database_provider,
            td.database_status, td.created_at, td.updated_at,
            b.business_name, b.business_slug
     FROM tenant_databases td
     JOIN businesses b ON b.id = td.business_id
     ORDER BY td.created_at ASC`
  );
  return result.rows;
}

export async function getTenantDatabaseByBusinessId(businessId) {
  const result = await query(
    `SELECT id, business_id, database_name, database_provider,
            database_status, created_at, updated_at
     FROM tenant_databases
     WHERE business_id = $1`,
    [businessId]
  );
  return result.rows[0] || null;
}

export async function createTenantDatabase({
  businessId,
  databaseName,
  databaseProvider = 'Neon PostgreSQL',
  databaseStatus = 'pending',
}) {
  const result = await query(
    `INSERT INTO tenant_databases (
       business_id, database_name, database_provider, database_status
     )
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [businessId, databaseName, databaseProvider, databaseStatus]
  );
  return result.rows[0];
}

export async function updateTenantDatabaseStatus(id, status) {
  const result = await query(
    `UPDATE tenant_databases
     SET database_status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [status, id]
  );
  return result.rows[0] || null;
}
