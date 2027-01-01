import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../.env');

function ensureEnvLoaded() {
  if (process.env.DATABASE_URL) return;
  if (typeof process.loadEnvFile === 'function' && fs.existsSync(ENV_PATH)) {
    try {
      process.loadEnvFile(ENV_PATH);
    } catch {
      // Ignore if environment variables are already configured externally
    }
  }
}

ensureEnvLoaded();

const rawConnectionString = process.env.DATABASE_URL?.trim() || '';
const connectionString = rawConnectionString.replace(/^['"]|['"]$/g, '').trim();

const isConfigured =
  Boolean(connectionString) &&
  connectionString !== 'YOUR_NEON_POSTGRESQL_CONNECTION_STRING';

const isLocalhost =
  connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

export const pool = isConfigured
  ? new Pool({
      connectionString,
      ssl: isLocalhost ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    })
  : null;

if (pool) {
  pool.on('error', (err) => {
    const safeMsg = String(err?.message || 'Unexpected PostgreSQL pool error').replace(
      /postgres(?:ql)?:\/\/[^\s]+/gi,
      '[REDACTED_DB_URL]'
    );
    console.error('[PostgreSQL Pool Error]', safeMsg);
  });
}

export async function query(text, params) {
  if (!pool) {
    throw new Error('DATABASE_URL is missing or not configured in backend/.env.');
  }
  return pool.query(text, params);
}

export default pool;
