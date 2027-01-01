import { Router } from 'express';
import { query as platformQuery } from '../config/platformDatabase.js';
import {
  getPoolCacheStats,
  getTenantPool,
  redactDbUri,
} from '../services/tenantConnectionManager.js';
import { tenantContext } from '../middleware/tenantContext.js';

const router = Router();

router.get('/tenants/workspaces', async (_req, res) => {
  try {
    const result = await platformQuery(
      `SELECT id, business_name, business_slug, business_type, status
       FROM businesses
       WHERE status = 'active'
       ORDER BY created_at ASC`
    );

    return res.json({
      success: true,
      workspaces: result.rows,
    });
  } catch (err) {
    const safeMsg = redactDbUri(err?.message || 'Failed to load business workspaces.');
    console.error('[Tenant Workspaces Error]', safeMsg);
    return res.status(500).json({
      success: false,
      error: 'Failed to load registered business workspaces.',
    });
  }
});

router.get('/tenants/workspaces/:businessId/test', async (req, res) => {
  try {
    const { pool, business, tenantDb, reused } = await getTenantPool(req.params.businessId);
    const result = await pool.query(
      'SELECT NOW() AS database_time, current_database() AS database_name;'
    );
    const row = result.rows?.[0];

    if (!row || row.database_name !== tenantDb.database_name) {
      return res.status(500).json({
        success: false,
        error: 'Connected database name did not match registered tenant database.',
      });
    }

    return res.json({
      success: true,
      businessId: business.id,
      businessName: business.business_name,
      databaseName: row.database_name,
      databaseTime: row.database_time,
      status: 'connected',
      poolReused: reused,
      cacheStats: getPoolCacheStats(),
    });
  } catch (err) {
    const statusCode = err?.statusCode || 503;
    const safeMsg = redactDbUri(err?.message || 'Tenant database connection test failed.');
    console.error('[Tenant Test Error]', { statusCode, message: safeMsg });

    return res.status(statusCode).json({
      success: false,
      status: 'failed',
      error: safeMsg,
    });
  }
});

router.get('/tenants/workspaces/:businessId/summary', async (req, res) => {
  try {
    const headerBusinessId = req.get('X-Business-Id');
    if (headerBusinessId && headerBusinessId.trim() !== req.params.businessId) {
      return res.status(400).json({
        success: false,
        error: 'X-Business-Id header does not match requested workspace ID.',
      });
    }

    const { pool, business, tenantDb, reused } = await getTenantPool(req.params.businessId);

    const [customersRes, productsRes, salesRes, purchasesRes, instCheckRes] =
      await Promise.all([
        pool.query('SELECT COUNT(*)::int AS count FROM customers'),
        pool.query('SELECT COUNT(*)::int AS count FROM products'),
        pool.query('SELECT COUNT(*)::int AS count FROM sales'),
        pool.query('SELECT COUNT(*)::int AS count FROM purchases'),
        pool.query("SELECT to_regclass('public.installment_contracts') AS table_ref"),
      ]);

    const counts = {
      customers: customersRes.rows[0].count,
      products: productsRes.rows[0].count,
      sales: salesRes.rows[0].count,
      purchases: purchasesRes.rows[0].count,
    };

    if (instCheckRes.rows[0]?.table_ref) {
      const instRes = await pool.query(
        'SELECT COUNT(*)::int AS count FROM installment_contracts'
      );
      counts.installment_contracts = instRes.rows[0].count;
    }

    return res.json({
      success: true,
      businessId: business.id,
      businessName: business.business_name,
      databaseName: tenantDb.database_name,
      poolReused: reused,
      counts,
    });
  } catch (err) {
    const statusCode = err?.statusCode || 503;
    const safeMsg = redactDbUri(err?.message || 'Failed to fetch tenant summary.');
    console.error('[Tenant Summary Error]', { statusCode, message: safeMsg });

    return res.status(statusCode).json({
      success: false,
      error: safeMsg,
    });
  }
});

// Middleware verification endpoint using X-Business-Id header
router.get('/tenants/current/verify', tenantContext, async (req, res) => {
  try {
    const result = await req.tenant.query(
      'SELECT NOW() AS database_time, current_database() AS database_name;'
    );
    return res.json({
      success: true,
      businessId: req.tenant.businessId,
      businessName: req.tenant.business.business_name,
      databaseName: result.rows[0]?.database_name,
      poolReused: req.tenant.poolReused,
    });
  } catch (err) {
    const safeMsg = redactDbUri(err?.message || 'Tenant middleware verification failed.');
    return res.status(503).json({ success: false, error: safeMsg });
  }
});

export default router;
