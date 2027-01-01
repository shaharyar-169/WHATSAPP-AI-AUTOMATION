-- 001_platform_dummy_data.sql
-- Idempotent seed data for platform_db (no fake login credentials)

-- 1. Seed initial businesses
INSERT INTO businesses (
  business_name,
  business_slug,
  business_type,
  country,
  description,
  status
)
VALUES
  (
    'Nasir TRD',
    'nasir-trd',
    'Electronics',
    'Pakistan',
    'Electronics retail and trading business.',
    'active'
  ),
  (
    'RAOSONS',
    'raosons',
    'Electronics and Installments',
    'Pakistan',
    'Electronics and installment sales business.',
    'active'
  )
ON CONFLICT (business_slug) DO NOTHING;

-- 2. Seed tenant database registry records linked to each business
INSERT INTO tenant_databases (
  business_id,
  database_name,
  database_provider,
  database_status
)
SELECT
  b.id,
  'tenant_nasir_trd',
  'Neon PostgreSQL',
  'pending'
FROM businesses b
WHERE b.business_slug = 'nasir-trd'
ON CONFLICT (database_name) DO NOTHING;

INSERT INTO tenant_databases (
  business_id,
  database_name,
  database_provider,
  database_status
)
SELECT
  b.id,
  'tenant_raosons',
  'Neon PostgreSQL',
  'pending'
FROM businesses b
WHERE b.business_slug = 'raosons'
ON CONFLICT (database_name) DO NOTHING;

-- 3. Seed global platform settings
INSERT INTO platform_settings (setting_key, setting_value, description)
VALUES
  (
    'platform_name',
    '{"value": "AI Business Management Platform"}'::jsonb,
    'Display name of the multi-tenant AI Business Management Platform.'
  ),
  (
    'default_ai_model',
    '{"provider": "Google Gemini", "model": "gemini-3.5-flash-lite"}'::jsonb,
    'Default AI model configured for platform assistants.'
  ),
  (
    'whatsapp_queue_policy',
    '{"intervalMs": 60000, "maxRecipients": 4}'::jsonb,
    'Sequential WhatsApp message delivery interval and batch limit.'
  )
ON CONFLICT (setting_key) DO NOTHING;
