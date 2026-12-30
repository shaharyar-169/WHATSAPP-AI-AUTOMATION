import { sendWhatsAppTextMessage } from '../whatsapp/messageSender.js';
import { emitEvent } from '../socket/socketHandler.js';

const DEFAULT_INTERVAL_MS = 60_000;

function getIntervalMs() {
  const envVal = Number(process.env.SEND_INTERVAL_MS);
  if (Number.isFinite(envVal) && envVal >= 1000) {
    return envVal;
  }
  return DEFAULT_INTERVAL_MS;
}

let activeTimer = null;
let cancelRequested = false;

let batchState = {
  batchId: null,
  status: 'idle', // idle | running | completed | cancelled
  total: 0,
  sent: 0,
  failed: 0,
  pending: 0,
  currentRecipient: null,
  nextSendAt: null,
  items: [],
};

function getSnapshot() {
  return {
    ...batchState,
    items: batchState.items.map((item) => ({ ...item })),
  };
}

export function getQueueProgress() {
  return getSnapshot();
}

export function isQueueRunning() {
  return batchState.status === 'running';
}

function clearWaitTimer() {
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
}

function waitWithCancellation(ms) {
  return new Promise((resolve) => {
    if (cancelRequested) {
      resolve(false);
      return;
    }
    activeTimer = setTimeout(() => {
      activeTimer = null;
      resolve(!cancelRequested);
    }, ms);
  });
}

async function processQueue(message) {
  const intervalMs = getIntervalMs();

  for (let i = 0; i < batchState.items.length; i++) {
    if (cancelRequested) break;

    // Wait 60 seconds BEFORE recipient 2, 3, 4 (recipient 1 sends immediately)
    if (i > 0) {
      batchState.currentRecipient = null;
      batchState.nextSendAt = new Date(Date.now() + intervalMs).toISOString();
      emitEvent('queue:progress', getSnapshot());

      const shouldContinue = await waitWithCancellation(intervalMs);
      if (!shouldContinue || cancelRequested) {
        break;
      }
    }

    const item = batchState.items[i];
    batchState.currentRecipient = item.recipient;
    batchState.nextSendAt = null;
    item.status = 'sending';
    emitEvent('queue:progress', getSnapshot());

    try {
      await sendWhatsAppTextMessage(item.recipient, message);
      item.status = 'sent';
      item.sentAt = new Date().toISOString();
      batchState.sent += 1;
      batchState.pending = Math.max(0, batchState.pending - 1);

      emitEvent('queue:message_sent', {
        recipient: item.recipient,
        index: i,
        sentAt: item.sentAt,
      });
    } catch (err) {
      item.status = 'failed';
      item.error = err?.message || 'Failed to send message.';
      item.failedAt = new Date().toISOString();
      batchState.failed += 1;
      batchState.pending = Math.max(0, batchState.pending - 1);

      emitEvent('queue:message_failed', {
        recipient: item.recipient,
        index: i,
        error: item.error,
      });
    }

    batchState.currentRecipient = null;
    emitEvent('queue:progress', getSnapshot());
  }

  if (cancelRequested) {
    for (const item of batchState.items) {
      if (item.status === 'pending') {
        item.status = 'cancelled';
      }
    }
    batchState.status = 'cancelled';
    batchState.pending = 0;
    batchState.currentRecipient = null;
    batchState.nextSendAt = null;
    emitEvent('queue:cancelled', getSnapshot());
    return;
  }

  batchState.status = 'completed';
  batchState.currentRecipient = null;
  batchState.nextSendAt = null;
  emitEvent('queue:completed', getSnapshot());
}

export function startMessageBatch({ message, recipients }) {
  if (isQueueRunning()) {
    const err = new Error('A sending batch is already in progress.');
    err.statusCode = 409;
    throw err;
  }

  cancelRequested = false;
  clearWaitTimer();

  batchState = {
    batchId: `batch_${Date.now()}`,
    status: 'running',
    total: recipients.length,
    sent: 0,
    failed: 0,
    pending: recipients.length,
    currentRecipient: null,
    nextSendAt: null,
    items: recipients.map((recipient) => ({
      recipient,
      status: 'pending',
      error: null,
      sentAt: null,
      failedAt: null,
    })),
  };

  const initialSnapshot = getSnapshot();
  emitEvent('queue:started', initialSnapshot);

  // Run sequentially in the background
  processQueue(message).catch((err) => {
    console.error('Unexpected queue error:', err);
    batchState.status = 'completed';
    batchState.currentRecipient = null;
    batchState.nextSendAt = null;
    emitEvent('queue:completed', getSnapshot());
  });

  return initialSnapshot;
}

export function stopMessageBatch() {
  if (!isQueueRunning()) {
    return { stopped: false, progress: getSnapshot() };
  }

  cancelRequested = true;
  clearWaitTimer();

  for (const item of batchState.items) {
    if (item.status === 'pending') {
      item.status = 'cancelled';
    }
  }

  batchState.status = 'cancelled';
  batchState.pending = 0;
  batchState.currentRecipient = null;
  batchState.nextSendAt = null;

  const snapshot = getSnapshot();
  emitEvent('queue:cancelled', snapshot);

  return { stopped: true, progress: snapshot };
}
