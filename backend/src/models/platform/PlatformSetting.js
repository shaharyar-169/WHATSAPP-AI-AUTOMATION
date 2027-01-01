import { query } from '../../config/platformDatabase.js';

export async function getAllSettings() {
  const result = await query(
    `SELECT id, setting_key, setting_value, description, created_at, updated_at
     FROM platform_settings
     ORDER BY setting_key ASC`
  );
  return result.rows;
}

export async function getSettingByKey(settingKey) {
  const result = await query(
    `SELECT id, setting_key, setting_value, description, created_at, updated_at
     FROM platform_settings
     WHERE setting_key = $1`,
    [settingKey]
  );
  return result.rows[0] || null;
}

export async function upsertSetting({ settingKey, settingValue, description = null }) {
  const result = await query(
    `INSERT INTO platform_settings (setting_key, setting_value, description)
     VALUES ($1, $2::jsonb, $3)
     ON CONFLICT (setting_key)
     DO UPDATE SET
       setting_value = EXCLUDED.setting_value,
       description = COALESCE(EXCLUDED.description, platform_settings.description),
       updated_at = NOW()
     RETURNING *`,
    [settingKey, JSON.stringify(settingValue), description]
  );
  return result.rows[0];
}
