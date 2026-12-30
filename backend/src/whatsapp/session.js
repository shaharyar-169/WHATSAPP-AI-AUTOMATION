import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { useMultiFileAuthState } from 'baileys';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const AUTH_INFO_DIR = path.resolve(__dirname, '../../auth_info');

export function ensureAuthDir() {
  if (!fs.existsSync(AUTH_INFO_DIR)) {
    fs.mkdirSync(AUTH_INFO_DIR, { recursive: true });
  }
}

export function hasSavedSession() {
  const credsPath = path.join(AUTH_INFO_DIR, 'creds.json');
  return fs.existsSync(credsPath);
}

export async function getAuthState() {
  ensureAuthDir();
  return useMultiFileAuthState(AUTH_INFO_DIR);
}

export function clearSession() {
  if (!fs.existsSync(AUTH_INFO_DIR)) return;
  const entries = fs.readdirSync(AUTH_INFO_DIR);
  for (const entry of entries) {
    if (entry === '.gitkeep') continue;
    const fullPath = path.join(AUTH_INFO_DIR, entry);
    fs.rmSync(fullPath, { recursive: true, force: true });
  }
}
