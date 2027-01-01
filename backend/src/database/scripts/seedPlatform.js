import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../../config/platformDatabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_PATH = path.resolve(
  __dirname,
  '../seeds/platform/001_platform_dummy_data.sql'
);

function redactUri(msg) {
  return String(msg || '').replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_DB_URL]');
}

async function seedPlatform() {
  if (!pool) {
    console.error(
      'Error: PLATFORM_DATABASE_URL is missing or not configured in backend/.env.'
    );
    process.exitCode = 1;
    return;
  }

  const sql = fs.readFileSync(SEED_PATH, 'utf8');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Platform database seed (001_platform_dummy_data.sql) completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Platform seed failed:', redactUri(err?.message));
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end().catch(() => {});
  }
}

seedPlatform();
