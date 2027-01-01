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
  campaignId: null,
  businessId: null,
  status: 'idle', // idle | running | completed | cancelled
  total: 0,
  sent: 0,
  failed: 0,
  skipped: 0,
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

async function processQueue(sharedMessage, { onItemUpdate, onBatchComplete } = {}) {
  const intervalMs = getIntervalMs();
  let sentOrAttemptedCount = 0;

  for (let i = 0; i < batchState.items.length; i++) {
    if (cancelRequested) break;

    const item = batchState.items[i];
    if (item.status === 'skipped') {
      continue;
    }

    // Wait 60 seconds before each subsequent active send attempt
    if (sentOrAttemptedCount > 0) {
      batchState.currentRecipient = null;
      batchState.nextSendAt = new Date(Date.now() + intervalMs).toISOString();
      emitEvent('queue:progress', getSnapshot());

      const shouldContinue = await waitWithCancellation(intervalMs);
      if (!shouldContinue || cancelRequested) {
        break;
      }
    }

    sentOrAttemptedCount += 1;
    batchState.currentRecipient = item.customerName
      ? `${item.customerName} (${item.recipient})`
      : item.recipient;
    batchState.nextSendAt = null;
    item.status = 'sending';
    emitEvent('queue:progress', getSnapshot());

    try {
      const textToSend = item.message || sharedMessage;
      await sendWhatsAppTextMessage(item.recipient, textToSend);
      item.status = 'sent';
      item.sentAt = new Date().toISOString();
      batchState.sent += 1;
      batchState.pending = Math.max(0, batchState.pending - 1);

      emitEvent('queue:message_sent', {
        recipient: item.recipient,
        customerName: item.customerName || null,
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
        customerName: item.customerName || null,
        index: i,
        error: item.error,
      });
    }

    if (typeof onItemUpdate === 'function') {
      onItemUpdate(item, getSnapshot());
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
    const snap = getSnapshot();
    if (typeof onBatchComplete === 'function') onBatchComplete(snap);
    emitEvent('queue:cancelled', snap);
    return;
  }

  batchState.status = 'completed';
  batchState.currentRecipient = null;
  batchState.nextSendAt = null;
  const snap = getSnapshot();
  if (typeof onBatchComplete === 'function') onBatchComplete(snap);
  emitEvent('queue:completed', snap);
}

/**
 * Starts a sequential WhatsApp batch.
 * Supports both manual mode ({ message, recipients }) and AI campaign mode ({ items, campaignId, businessId }).
 */
export function startMessageBatch({
  message = '',
  recipients = [],
  items = null,
  campaignId = null,
  businessId = null,
  onItemUpdate = null,
  onBatchComplete = null,
}) {
  if (isQueueRunning()) {
    const err = new Error('A sending batch is already in progress.');
    err.statusCode = 409;
    throw err;
  }

  cancelRequested = false;
  clearWaitTimer();

  const normalizedItems = Array.isArray(items)
    ? items.map((entry) => ({
        recipient: entry.recipient,
        message: entry.message || message,
        customerId: entry.customerId || null,
        customerCode: entry.customerCode || null,
        customerName: entry.customerName || null,
        status: entry.skip ? 'skipped' : 'pending',
        error: entry.skip ? entry.skipReason || 'Skipped' : null,
        sentAt: null,
        failedAt: null,
      }))
    : recipients.map((recipient) => ({
        recipient,
        message,
        customerId: null,
        customerCode: null,
        customerName: null,
        status: 'pending',
        error: null,
        sentAt: null,
        failedAt: null,
      }));

  const skippedCount = normalizedItems.filter((i) => i.status === 'skipped').length;
  const pendingCount = normalizedItems.filter((i) => i.status === 'pending').length;

  batchState = {
    batchId: `batch_${Date.now()}`,
    campaignId,
    businessId,
    status: pendingCount === 0 ? 'completed' : 'running',
    total: normalizedItems.length,
    sent: 0,
    failed: 0,
    skipped: skippedCount,
    pending: pendingCount,
    currentRecipient: null,
    nextSendAt: null,
    items: normalizedItems,
  };

  const initialSnapshot = getSnapshot();
  if (pendingCount === 0) {
    if (typeof onBatchComplete === 'function') onBatchComplete(initialSnapshot);
    emitEvent('queue:completed', initialSnapshot);
    return initialSnapshot;
  }

  emitEvent('queue:started', initialSnapshot);

  processQueue(message, { onItemUpdate, onBatchComplete }).catch((err) => {
    console.error('Unexpected queue error:', err);
    batchState.status = 'completed';
    batchState.currentRecipient = null;
    batchState.nextSendAt = null;
    const snap = getSnapshot();
    if (typeof onBatchComplete === 'function') onBatchComplete(snap);
    emitEvent('queue:completed', snap);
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
