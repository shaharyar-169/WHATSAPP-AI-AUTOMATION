import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { pool as platformPool } from '../../config/platformDatabase.js';
import { getAllTenantDatabases } from '../../models/platform/TenantDatabase.js';

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../../.env');
const COMMON_MIGRATIONS_DIR = path.resolve(__dirname, '../migrations/tenant/common');
const RAOSONS_MIGRATIONS_DIR = path.resolve(__dirname, '../migrations/tenant/raosons');

function ensureEnvLoaded() {
  if (process.env.NEON_ADMIN_DATABASE_URL || process.env.DATABASE_URL) return;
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

function buildTenantUrl(baseConnectionString, dbName) {
  const parsed = new URL(baseConnectionString);
  parsed.pathname = `/${dbName}`;
  return parsed.toString();
}

function getSqlFiles(dirPath, prefix) {
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((fileName) => ({
      migrationKey: `${prefix}/${fileName}`,
      fullPath: path.join(dirPath, fileName),
    }));
}

async function runMigrationsForTenant(baseConnectionString, tenant) {
  const dbName = tenant.database_name;
  const tenantUrl = buildTenantUrl(baseConnectionString, dbName);
  const isLocalhost =
    tenantUrl.includes('localhost') || tenantUrl.includes('127.0.0.1');

  const client = new Client({
    connectionString: tenantUrl,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
  });

  const migrationsToRun = [...getSqlFiles(COMMON_MIGRATIONS_DIR, 'common')];
  if (tenant.business_slug === 'raosons' || dbName === 'tenant_raosons') {
    migrationsToRun.push(...getSqlFiles(RAOSONS_MIGRATIONS_DIR, 'raosons'));
  }

  try {
    await client.connect();

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRes = await client.query('SELECT migration_name FROM schema_migrations');
    const appliedSet = new Set(appliedRes.rows.map((r) => r.migration_name));

    for (const migration of migrationsToRun) {
      if (appliedSet.has(migration.migrationKey)) {
        console.log(`[${dbName}] Skipping already applied migration: ${migration.migrationKey}`);
        continue;
      }

      const sql = fs.readFileSync(migration.fullPath, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (migration_name) VALUES ($1)',
          [migration.migrationKey]
        );
        await client.query('COMMIT');
        console.log(`[${dbName}] Applied migration: ${migration.migrationKey}`);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(
          `Migration "${migration.migrationKey}" failed on "${dbName}": ${err.message}`
        );
      }
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function migrateTenants() {
  ensureEnvLoaded();

  const rawBaseUrl =
    process.env.DATABASE_URL?.trim() ||
    process.env.NEON_ADMIN_DATABASE_URL?.trim() ||
    '';
  const baseConnectionString = rawBaseUrl.replace(/^['"]|['"]$/g, '').trim();

  if (!baseConnectionString) {
    console.error('Error: DATABASE_URL or NEON_ADMIN_DATABASE_URL is missing in backend/.env.');
    process.exitCode = 1;
    return;
  }

  if (!platformPool) {
    console.error('Error: PLATFORM_DATABASE_URL is missing in backend/.env.');
    process.exitCode = 1;
    return;
  }

  try {
    const tenants = await getAllTenantDatabases();
    const activeTenants = tenants.filter((t) => t.database_status === 'active');

    if (activeTenants.length === 0) {
      console.log('No active tenant databases found in platform_db.tenant_databases.');
      return;
    }

    for (const tenant of activeTenants) {
      await runMigrationsForTenant(baseConnectionString, tenant);
    }

    console.log('All tenant database migrations completed successfully.');
  } catch (err) {
    console.error('Tenant migration error:', redactUri(err?.message || 'Unknown error'));
    process.exitCode = 1;
  } finally {
    await platformPool.end().catch(() => {});
  }
}

migrateTenants();
