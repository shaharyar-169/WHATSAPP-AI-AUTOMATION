import { query } from '../../config/platformDatabase.js';

export async function getAllUsers() {
  const result = await query(
    `SELECT id, full_name, email, mobile, status, created_at, updated_at
     FROM users
     ORDER BY created_at ASC`
  );
  return result.rows;
}

export async function getUserById(id) {
  const result = await query(
    `SELECT id, full_name, email, mobile, status, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function getUserByEmail(email) {
  const result = await query(
    `SELECT id, full_name, email, mobile, status, created_at, updated_at
     FROM users
     WHERE email = $1`,
    [email]
  );
  return result.rows[0] || null;
}

export async function createUser({ fullName, email, mobile = null, status = 'active' }) {
  const result = await query(
    `INSERT INTO users (full_name, email, mobile, status)
     VALUES ($1, $2, $3, $4)
     RETURNING id, full_name, email, mobile, status, created_at, updated_at`,
    [fullName, email, mobile, status]
  );
  return result.rows[0];
}

export async function updateUserStatus(id, status) {
  const result = await query(
    `UPDATE users
     SET status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, full_name, email, mobile, status, created_at, updated_at`,
    [status, id]
  );
  return result.rows[0] || null;
}
