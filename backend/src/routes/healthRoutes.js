import { Router } from 'express';
import { query } from '../config/database.js';

const router = Router();

router.get('/health/database', async (_req, res) => {
  try {
    const result = await query(`
      SELECT
        NOW() AS database_time,
        current_database() AS database_name;
    `);

    const row = result.rows?.[0] || {};

    return res.json({
      success: true,
      database: {
        connected: true,
        database_time: row.database_time,
        database_name: row.database_name,
      },
    });
  } catch (err) {
    const rawMsg = typeof err?.message === 'string' ? err.message : 'Database connection failed.';
    const safeMsg = rawMsg.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_DB_URL]');
    console.error('[Database Health Error]', safeMsg);

    const isConfigError = safeMsg.includes('DATABASE_URL');
    return res.status(isConfigError ? 500 : 503).json({
      success: false,
      database: {
        connected: false,
      },
      error: isConfigError
        ? 'Database connection string is not configured on the server.'
        : 'Unable to connect to PostgreSQL database.',
    });
  }
});

export default router;
