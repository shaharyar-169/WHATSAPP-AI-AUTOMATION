import { getTenantPool, redactDbUri } from '../services/tenantConnectionManager.js';

/**
 * Resolves and attaches the active tenant database context from X-Business-Id.
 * Development workspace selector mechanism only (not production authorization).
 */
export async function tenantContext(req, res, next) {
  const businessId = req.get('X-Business-Id');

  if (!businessId || !businessId.trim()) {
    return res.status(400).json({
      success: false,
      error: 'Missing X-Business-Id header.',
    });
  }

  try {
    const { pool, business, tenantDb, reused } = await getTenantPool(businessId);
    req.tenant = {
      businessId: business.id,
      business,
      tenantDb,
      pool,
      poolReused: reused,
      query: (text, params) => pool.query(text, params),
    };
    return next();
  } catch (err) {
    const statusCode = err?.statusCode || 500;
    const safeMsg = redactDbUri(err?.message || 'Failed to resolve tenant context.');
    console.error('[Tenant Context Error]', { statusCode, message: safeMsg });

    return res.status(statusCode).json({
      success: false,
      error: safeMsg,
    });
  }
}
