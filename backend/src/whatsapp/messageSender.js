import { getWhatsAppSocket } from './connection.js';

export function normalizePhoneNumber(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[\s\-().]/g, '');
}

export function validatePhoneNumber(raw) {
  const cleaned = normalizePhoneNumber(raw);
  if (!cleaned) {
    return { valid: false, error: 'Phone number is empty.' };
  }

  if (!cleaned.startsWith('+')) {
    return { valid: false, error: `Number "${raw}" must include a country code starting with +.` };
  }

  if (cleaned.startsWith('+92')) {
    if (!/^\+92\d{10}$/.test(cleaned)) {
      return {
        valid: false,
        error: `Pakistan number "${raw}" must be +92 followed by 10 digits.`,
      };
    }
    return { valid: true, normalized: cleaned };
  }

  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return {
      valid: false,
      error: `Number "${raw}" is not a valid international phone number (8–15 digits).`,
    };
  }

  return { valid: true, normalized: cleaned };
}

export function validateRecipientList(rawRecipients) {
  if (!Array.isArray(rawRecipients)) {
    return { valid: false, error: 'Recipients must be an array.' };
  }

  const nonEmpty = rawRecipients
    .map((r) => normalizePhoneNumber(String(r ?? '')))
    .filter(Boolean);

  if (nonEmpty.length === 0) {
    return { valid: false, error: 'At least one recipient number is required.' };
  }

  if (nonEmpty.length > 4) {
    return { valid: false, error: 'A maximum of 4 recipients is allowed.' };
  }

  const seen = new Set();
  const normalizedList = [];

  for (const num of nonEmpty) {
    const check = validatePhoneNumber(num);
    if (!check.valid) {
      return { valid: false, error: check.error };
    }
    if (seen.has(check.normalized)) {
      return { valid: false, error: `Duplicate recipient number: ${check.normalized}` };
    }
    seen.add(check.normalized);
    normalizedList.push(check.normalized);
  }

  return { valid: true, recipients: normalizedList };
}

export function toWhatsAppJid(normalizedPhone) {
  const digits = normalizedPhone.replace(/^\+/, '');
  return `${digits}@s.whatsapp.net`;
}

export async function sendWhatsAppTextMessage(normalizedPhone, text) {
  const sock = getWhatsAppSocket();
  if (!sock) {
    throw new Error('WhatsApp is not connected.');
  }

  let targetJid = toWhatsAppJid(normalizedPhone);

  // Best-effort check if number is registered on WhatsApp.
  // If WhatsApp's usync query returns bad-request on some accounts/versions, fall back to direct JID.
  try {
    const results = await sock.onWhatsApp(normalizedPhone);
    const exists = Array.isArray(results) ? results[0] : null;
    if (exists) {
      if (!exists.exists) {
        throw new Error('Phone number is not registered on WhatsApp.');
      }
      if (exists.jid) {
        targetJid = exists.jid;
      }
    }
  } catch (checkErr) {
    if (checkErr?.message === 'Phone number is not registered on WhatsApp.') {
      throw checkErr;
    }
    console.warn('[WhatsApp onWhatsApp check skipped]', checkErr?.message || checkErr);
  }

  try {
    await sock.sendMessage(targetJid, { text });
  } catch (sendErr) {
    console.error('[WhatsApp sendMessage error]', {
      targetJid,
      message: sendErr?.message,
      output: sendErr?.output,
      data: sendErr?.data,
      stack: sendErr?.stack,
    });
    throw sendErr;
  }
}
