import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../../config/platformDatabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_PATH = path.resolve(
  __dirname,
  '../migrations/platform/001_create_platform_tables.sql'
);

function redactUri(msg) {
  return String(msg || '').replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_DB_URL]');
}

async function migratePlatform() {
  if (!pool) {
    console.error(
      'Error: PLATFORM_DATABASE_URL is missing or not configured in backend/.env.'
    );
    process.exitCode = 1;
    return;
  }

  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Platform database migration (001_create_platform_tables.sql) completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Platform migration failed:', redactUri(err?.message));
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end().catch(() => {});
  }
}

migratePlatform();
