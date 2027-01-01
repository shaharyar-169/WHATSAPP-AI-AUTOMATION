import { io } from 'socket.io-client';

const API_BASE = import.meta.env.VITE_API_URL || '';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || data.message || `Request failed (${response.status})`);
    error.status = response.status;
    error.details = data.details;
    throw error;
  }
  return data;
}

export const whatsappApi = {
  connectWhatsApp: () => request('/api/whatsapp/connect', { method: 'POST' }),
  getWhatsAppStatus: () => request('/api/whatsapp/status'),
  disconnectWhatsApp: () => request('/api/whatsapp/disconnect', { method: 'POST' }),
  sendMessages: (payload) =>
    request('/api/messages/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  stopSending: () => request('/api/messages/stop', { method: 'POST' }),
  getSendingProgress: () => request('/api/messages/progress'),
  revalidateCampaign: ({ businessId, campaignId, recipients }) =>
    request('/api/whatsapp/campaign/revalidate', {
      method: 'POST',
      headers: {
        'X-Business-Id': businessId,
      },
      body: JSON.stringify({ campaignId, recipients }),
    }),
  sendCampaign: ({ businessId, campaignId, recipients }) =>
    request('/api/whatsapp/campaign/send', {
      method: 'POST',
      headers: {
        'X-Business-Id': businessId,
      },
      body: JSON.stringify({ campaignId, recipients }),
    }),
};

export function createSocketConnection() {
  return io(SOCKET_URL || window.location.origin, {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
  });
}
