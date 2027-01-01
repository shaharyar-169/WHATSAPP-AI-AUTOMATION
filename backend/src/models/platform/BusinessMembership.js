import { query } from '../../config/platformDatabase.js';

export async function getMembershipsByBusinessId(businessId) {
  const result = await query(
    `SELECT bm.id, bm.user_id, bm.business_id, bm.role, bm.status,
            bm.created_at, bm.updated_at, u.full_name, u.email
     FROM business_memberships bm
     JOIN users u ON u.id = bm.user_id
     WHERE bm.business_id = $1
     ORDER BY bm.created_at ASC`,
    [businessId]
  );
  return result.rows;
}

export async function getMembershipsByUserId(userId) {
  const result = await query(
    `SELECT bm.id, bm.user_id, bm.business_id, bm.role, bm.status,
            bm.created_at, bm.updated_at, b.business_name, b.business_slug
     FROM business_memberships bm
     JOIN businesses b ON b.id = bm.business_id
     WHERE bm.user_id = $1
     ORDER BY bm.created_at ASC`,
    [userId]
  );
  return result.rows;
}

export async function createMembership({ userId, businessId, role = 'staff', status = 'active' }) {
  const result = await query(
    `INSERT INTO business_memberships (user_id, business_id, role, status)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [userId, businessId, role, status]
  );
  return result.rows[0];
}

export async function updateMembershipRole(id, role) {
  const result = await query(
    `UPDATE business_memberships
     SET role = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [role, id]
  );
  return result.rows[0] || null;
}
