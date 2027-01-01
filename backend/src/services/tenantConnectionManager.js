import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { getBusinessById } from '../models/platform/Business.js';
import { getTenantDatabaseByBusinessId } from '../models/platform/TenantDatabase.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.resolve(__dirname, '../../.env');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DB_IDENTIFIER_REGEX = /^[a-z_][a-z0-9_]{0,62}$/;

const tenantPools = new Map();

function ensureEnvLoaded() {
  if (
    process.env.TENANT_BASE_DATABASE_URL ||
    process.env.PLATFORM_DATABASE_URL ||
    process.env.DATABASE_URL
  ) {
    return;
  }
  if (typeof process.loadEnvFile === 'function' && fs.existsSync(ENV_PATH)) {
    try {
      process.loadEnvFile(ENV_PATH);
    } catch {
      // Ignore if environment is already configured externally
    }
  }
}

export function redactDbUri(msg) {
  return String(msg || '').replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_DB_URL]');
}

function createTenantError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function buildTenantConnectionString(databaseName) {
  ensureEnvLoaded();
  const rawBase =
    process.env.TENANT_BASE_DATABASE_URL?.trim() ||
    process.env.PLATFORM_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    '';
  const baseUrl = rawBase.replace(/^['"]|['"]$/g, '').trim();

  if (!baseUrl) {
    throw createTenantError(
      500,
      'Base database URL is not configured on the server for tenant resolution.'
    );
  }

  const parsed = new URL(baseUrl);
  parsed.pathname = `/${databaseName}`;
  return parsed.toString();
}

export async function resolveTenantContext(businessId) {
  if (typeof businessId !== 'string' || !UUID_REGEX.test(businessId.trim())) {
    throw createTenantError(400, 'Invalid business ID format. Expected a valid UUID.');
  }

  const cleanId = businessId.trim();
  const business = await getBusinessById(cleanId);
  if (!business) {
    throw createTenantError(404, 'Business workspace not found.');
  }

  if (business.status !== 'active') {
    throw createTenantError(
      403,
      `Business "${business.business_name}" is currently ${business.status}.`
    );
  }

  const tenantDb = await getTenantDatabaseByBusinessId(cleanId);
  if (!tenantDb) {
    throw createTenantError(
      404,
      `No tenant database registered for business "${business.business_name}".`
    );
  }

  if (tenantDb.database_status !== 'active') {
    throw createTenantError(
      403,
      `Tenant database for "${business.business_name}" is currently ${tenantDb.database_status}.`
    );
  }

  if (!DB_IDENTIFIER_REGEX.test(tenantDb.database_name)) {
    throw createTenantError(500, 'Registered tenant database name is invalid.');
  }

  return { business, tenantDb };
}

export async function getTenantPool(businessId) {
  const { business, tenantDb } = await resolveTenantContext(businessId);
  const cacheKey = tenantDb.database_name;

  if (tenantPools.has(cacheKey)) {
    return {
      pool: tenantPools.get(cacheKey),
      business,
      tenantDb,
      reused: true,
    };
  }

  const connectionString = buildTenantConnectionString(tenantDb.database_name);
  const isLocalhost =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  const pool = new Pool({
    connectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  pool.on('error', (err) => {
    console.error(
      `[Tenant Pool Error: ${tenantDb.database_name}]`,
      redactDbUri(err?.message || 'Unexpected tenant pool error')
    );
  });

  tenantPools.set(cacheKey, pool);

  return {
    pool,
    business,
    tenantDb,
    reused: false,
  };
}

export async function queryTenant(businessId, text, params) {
  const { pool } = await getTenantPool(businessId);
  return pool.query(text, params);
}

export function getPoolCacheStats() {
  return {
    activePoolCount: tenantPools.size,
    cachedDatabases: Array.from(tenantPools.keys()),
  };
}

export async function closeAllTenantPools() {
  const entries = Array.from(tenantPools.entries());
  tenantPools.clear();
  await Promise.allSettled(entries.map(([, pool]) => pool.end()));
}
