import { query } from '../../config/platformDatabase.js';

export async function getAllBusinesses() {
  const result = await query(
    `SELECT id, business_name, business_slug, business_type, mobile, email,
            address, city, country, description, status, created_at, updated_at
     FROM businesses
     ORDER BY created_at ASC`
  );
  return result.rows;
}

export async function getBusinessById(id) {
  const result = await query(
    `SELECT id, business_name, business_slug, business_type, mobile, email,
            address, city, country, description, status, created_at, updated_at
     FROM businesses
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function getBusinessBySlug(slug) {
  const result = await query(
    `SELECT id, business_name, business_slug, business_type, mobile, email,
            address, city, country, description, status, created_at, updated_at
     FROM businesses
     WHERE business_slug = $1`,
    [slug]
  );
  return result.rows[0] || null;
}

export async function createBusiness({
  businessName,
  businessSlug,
  businessType,
  mobile = null,
  email = null,
  address = null,
  city = null,
  country = 'Pakistan',
  description = null,
  status = 'active',
}) {
  const result = await query(
    `INSERT INTO businesses (
       business_name, business_slug, business_type, mobile, email,
       address, city, country, description, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [businessName, businessSlug, businessType, mobile, email, address, city, country, description, status]
  );
  return result.rows[0];
}

export async function updateBusiness(id, fields) {
  const allowed = {
    businessName: 'business_name',
    businessType: 'business_type',
    mobile: 'mobile',
    email: 'email',
    address: 'address',
    city: 'city',
    country: 'country',
    description: 'description',
    status: 'status',
  };

  const updates = [];
  const values = [];
  let idx = 1;

  for (const [key, col] of Object.entries(allowed)) {
    if (fields[key] !== undefined) {
      updates.push(`${col} = $${idx++}`);
      values.push(fields[key]);
    }
  }

  if (updates.length === 0) {
    return getBusinessById(id);
  }

  updates.push('updated_at = NOW()');
  values.push(id);

  const result = await query(
    `UPDATE businesses SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return result.rows[0] || null;
}
