import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../../.env');
const TARGET_DB_NAME = 'platform_db';

function ensureEnvLoaded() {
  if (process.env.NEON_ADMIN_DATABASE_URL) return;
  if (typeof process.loadEnvFile === 'function' && fs.existsSync(ENV_PATH)) {
    try {
      process.loadEnvFile(ENV_PATH);
    } catch {
      // Ignore if environment variables are already configured externally
    }
  }
}

function redactUri(msg) {
  return String(msg || '').replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_DB_URL]');
}

async function createPlatformDatabase() {
  ensureEnvLoaded();

  const rawAdminUrl = process.env.NEON_ADMIN_DATABASE_URL?.trim() || '';
  const adminConnectionString = rawAdminUrl.replace(/^['"]|['"]$/g, '').trim();

  if (
    !adminConnectionString ||
    adminConnectionString === 'NEON_DIRECT_ADMIN_CONNECTION'
  ) {
    console.error(
      'Error: NEON_ADMIN_DATABASE_URL is missing or not configured in backend/.env.'
    );
    process.exitCode = 1;
    return;
  }

  const isLocalhost =
    adminConnectionString.includes('localhost') ||
    adminConnectionString.includes('127.0.0.1');

  const client = new Client({
    connectionString: adminConnectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
  });

  try {
    await client.connect();

    const existsResult = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [TARGET_DB_NAME]
    );

    if (existsResult.rowCount > 0) {
      console.log(`Database "${TARGET_DB_NAME}" already exists. Skipping creation.`);
      return;
    }

    await client.query(`CREATE DATABASE ${TARGET_DB_NAME};`);
    console.log(`Database "${TARGET_DB_NAME}" created successfully.`);
  } catch (err) {
    const safeMsg = redactUri(err?.message || 'Unknown database error.');
    if (err?.code === '42501') {
      console.error(
        `Permission denied (42501): The Neon role does not have CREATEDB privilege to create "${TARGET_DB_NAME}". Details: ${safeMsg}`
      );
    } else {
      console.error(`Failed to create "${TARGET_DB_NAME}":`, safeMsg);
    }
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

createPlatformDatabase();
