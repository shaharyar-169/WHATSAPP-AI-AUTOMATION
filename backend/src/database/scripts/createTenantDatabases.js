import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { pool as platformPool } from '../../config/platformDatabase.js';
import {
  getAllTenantDatabases,
  updateTenantDatabaseStatus,
} from '../../models/platform/TenantDatabase.js';

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../../.env');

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

function buildTenantUrl(adminConnectionString, dbName) {
  const parsed = new URL(adminConnectionString);
  parsed.pathname = `/${dbName}`;
  return parsed.toString();
}

function isValidDbIdentifier(name) {
  return typeof name === 'string' && /^[a-z_][a-z0-9_]{0,62}$/.test(name);
}

async function verifyTenantConnection(connectionString, expectedDbName) {
  const isLocalhost =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  const client = new Client({
    connectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    const res = await client.query(
      'SELECT NOW() AS database_time, current_database() AS database_name;'
    );
    const row = res.rows?.[0];

    if (!row || row.database_name !== expectedDbName) {
      throw new Error(
        `Database name mismatch: expected "${expectedDbName}", got "${row?.database_name}".`
      );
    }

    return row;
  } finally {
    await client.end().catch(() => {});
  }
}

async function createAndVerifyTenants() {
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

  if (!platformPool) {
    console.error(
      'Error: PLATFORM_DATABASE_URL is missing or not configured in backend/.env.'
    );
    process.exitCode = 1;
    return;
  }

  const isLocalhost =
    adminConnectionString.includes('localhost') ||
    adminConnectionString.includes('127.0.0.1');

  const adminClient = new Client({
    connectionString: adminConnectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
  });

  try {
    const tenants = await getAllTenantDatabases();
    if (tenants.length === 0) {
      console.log('No tenant databases found in platform_db.tenant_databases.');
      return;
    }

    await adminClient.connect();

    for (const tenant of tenants) {
      const dbName = tenant.database_name;
      if (!isValidDbIdentifier(dbName)) {
        console.error(`Invalid database identifier "${dbName}". Skipping.`);
        process.exitCode = 1;
        continue;
      }

      try {
        const existsRes = await adminClient.query(
          'SELECT 1 FROM pg_database WHERE datname = $1',
          [dbName]
        );

        const alreadyExisted = existsRes.rowCount > 0;
        if (alreadyExisted) {
          console.log(`Database "${dbName}" already exists. Skipping creation.`);
        } else {
          await adminClient.query(`CREATE DATABASE "${dbName}";`);
          console.log(`Database "${dbName}" created successfully.`);
        }

        const tenantUrl = buildTenantUrl(adminConnectionString, dbName);
        const verification = await verifyTenantConnection(tenantUrl, dbName);
        console.log(
          `Verified "${dbName}" -> current_database="${verification.database_name}", database_time="${verification.database_time.toISOString()}"`
        );

        const updated = await updateTenantDatabaseStatus(tenant.id, 'active');
        console.log(
          `Updated platform_db.tenant_databases for "${dbName}" -> status="${updated.database_status}"`
        );
      } catch (err) {
        console.error(
          `Failed processing "${dbName}":`,
          redactUri(err?.message || 'Unknown error')
        );
        process.exitCode = 1;
      }
    }
  } catch (err) {
    console.error(
      'Tenant database creation failed:',
      redactUri(err?.message || 'Unknown error')
    );
    process.exitCode = 1;
  } finally {
    await adminClient.end().catch(() => {});
    await platformPool.end().catch(() => {});
  }
}

createAndVerifyTenants();
