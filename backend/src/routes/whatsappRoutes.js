import { Router } from 'express';
import {
  disconnectWhatsApp,
  getWhatsAppStatus,
  initWhatsAppConnection,
} from '../whatsapp/connection.js';
import { validateRecipientList } from '../whatsapp/messageSender.js';
import {
  getQueueProgress,
  isQueueRunning,
  startMessageBatch,
  stopMessageBatch,
} from '../queue/messageQueue.js';

const router = Router();

router.post('/whatsapp/connect', async (_req, res) => {
  try {
    const status = await initWhatsAppConnection();
    res.json(status);
  } catch (err) {
    res.status(500).json({
      error: err?.message || 'Failed to initialize WhatsApp connection.',
    });
  }
});

router.get('/whatsapp/status', (_req, res) => {
  res.json(getWhatsAppStatus());
});

router.post('/whatsapp/disconnect', async (_req, res) => {
  try {
    if (isQueueRunning()) {
      stopMessageBatch();
    }
    const status = await disconnectWhatsApp({ logout: true });
    res.json(status);
  } catch (err) {
    res.status(500).json({
      error: err?.message || 'Failed to disconnect WhatsApp.',
    });
  }
});

router.post('/messages/send', (req, res) => {
  const waStatus = getWhatsAppStatus();
  if (waStatus.status !== 'connected') {
    return res.status(400).json({
      error: 'WhatsApp is not connected. Please scan the QR code first.',
    });
  }

  if (isQueueRunning()) {
    return res.status(409).json({
      error: 'A sending batch is already in progress. Stop it before starting a new one.',
    });
  }

  const rawMessage = req.body?.message;
  if (typeof rawMessage !== 'string' || rawMessage.trim().length === 0) {
    return res.status(400).json({ error: 'Message text is required.' });
  }

  if (rawMessage.length > 4096) {
    return res.status(400).json({ error: 'Message exceeds maximum length of 4096 characters.' });
  }

  const validation = validateRecipientList(req.body?.recipients);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  try {
    const progress = startMessageBatch({
      message: rawMessage.trim(),
      recipients: validation.recipients,
    });
    return res.status(202).json({
      message: 'Message sending batch started.',
      progress,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Failed to start message batch.',
    });
  }
});

router.post('/messages/stop', (_req, res) => {
  const result = stopMessageBatch();
  res.json({
    message: result.stopped
      ? 'Pending messages cancelled.'
      : 'No active sending batch to stop.',
    ...result,
  });
});

router.get('/messages/progress', (_req, res) => {
  res.json(getQueueProgress());
});

export default router;
