import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from 'baileys';
import pino from 'pino';
import { clearSession, getAuthState } from './session.js';
import { emitEvent } from '../socket/socketHandler.js';

const logger = pino({ level: 'silent' });

let activeSocket = null;
let isInitializing = false;
let explicitDisconnect = false;
let reconnectTimer = null;

const state = {
  status: 'disconnected', // disconnected | connecting | qr_ready | connected | reconnecting
  qrCode: null,
  qrExpired: false,
  user: null,
};

function setStatus(nextStatus, extra = {}) {
  state.status = nextStatus;
  if ('qrCode' in extra) state.qrCode = extra.qrCode;
  if ('qrExpired' in extra) state.qrExpired = extra.qrExpired;
  if ('user' in extra) state.user = extra.user;

  emitEvent('whatsapp:status', {
    status: state.status,
    user: state.user,
  });
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function cleanupSocketInstance() {
  if (activeSocket) {
    try {
      activeSocket.ev.removeAllListeners('connection.update');
      activeSocket.ev.removeAllListeners('creds.update');
      activeSocket.end(undefined);
    } catch {
      // Ignore cleanup errors on closed sockets
    }
    activeSocket = null;
  }
}

export function getWhatsAppStatus() {
  return {
    status: state.status,
    qrCode: state.qrCode,
    qrExpired: state.qrExpired,
    user: state.user,
  };
}

export function getWhatsAppSocket() {
  if (state.status !== 'connected' || !activeSocket) {
    return null;
  }
  return activeSocket;
}

export async function initWhatsAppConnection({ isReconnect = false } = {}) {
  if (isInitializing) {
    return getWhatsAppStatus();
  }

  if (activeSocket && (state.status === 'connected' || state.status === 'qr_ready')) {
    return getWhatsAppStatus();
  }

  isInitializing = true;
  explicitDisconnect = false;
  clearReconnectTimer();
  cleanupSocketInstance();

  setStatus(isReconnect ? 'reconnecting' : 'connecting', {
    qrCode: null,
    qrExpired: false,
  });

  try {
    const { state: authState, saveCreds } = await getAuthState();
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: authState,
      logger,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });

    activeSocket = sock;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
      // Ignore events from stale sockets
      if (sock !== activeSocket) return;

      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        state.qrCode = qr;
        state.qrExpired = false;
        state.status = 'qr_ready';
        emitEvent('whatsapp:qr', { qr });
        emitEvent('whatsapp:status', { status: 'qr_ready', user: null });
      }

      if (connection === 'open') {
        const rawId = sock.user?.id || '';
        const phone = rawId.split(':')[0].split('@')[0] || null;
        setStatus('connected', {
          qrCode: null,
          qrExpired: false,
          user: {
            id: rawId,
            name: sock.user?.name || 'Shaharyar',
            phone,
          },
        });
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const wasWaitingForQr = state.status === 'qr_ready' || Boolean(state.qrCode);

        cleanupSocketInstance();

        if (explicitDisconnect) {
          setStatus('disconnected', { qrCode: null, user: null });
          return;
        }

        if (statusCode === DisconnectReason.loggedOut) {
          clearSession();
          setStatus('disconnected', { qrCode: null, qrExpired: false, user: null });
          return;
        }

        // QR timed out before user scanned it
        if (wasWaitingForQr && statusCode === DisconnectReason.timedOut) {
          state.status = 'disconnected';
          state.qrCode = null;
          state.qrExpired = true;
          state.user = null;
          emitEvent('whatsapp:qr_expired');
          emitEvent('whatsapp:status', { status: 'disconnected', user: null });
          return;
        }

        // Safe automatic reconnect for transient disconnects or restartRequired (515)
        setStatus('reconnecting', { qrCode: null });
        clearReconnectTimer();
        reconnectTimer = setTimeout(() => {
          initWhatsAppConnection({ isReconnect: true }).catch(() => {
            setStatus('disconnected', { qrCode: null, user: null });
          });
        }, 2000);
      }
    });

    return getWhatsAppStatus();
  } catch (err) {
    cleanupSocketInstance();
    setStatus('disconnected', { qrCode: null, user: null });
    throw err;
  } finally {
    isInitializing = false;
  }
}

export async function disconnectWhatsApp({ logout = true } = {}) {
  explicitDisconnect = true;
  clearReconnectTimer();

  const sock = activeSocket;
  if (sock) {
    try {
      if (logout && state.status === 'connected') {
        await sock.logout();
      }
    } catch {
      // Proceed with local cleanup even if remote logout fails
    }
    cleanupSocketInstance();
  }

  if (logout) {
    clearSession();
  }

  setStatus('disconnected', {
    qrCode: null,
    qrExpired: false,
    user: null,
  });

  return getWhatsAppStatus();
}

export function shutdownWhatsAppConnection() {
  explicitDisconnect = true;
  clearReconnectTimer();
  cleanupSocketInstance();
}
