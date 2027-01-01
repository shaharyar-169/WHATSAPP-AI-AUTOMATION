import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import whatsappRoutes from './src/routes/whatsappRoutes.js';
import aiRoutes from './src/routes/aiRoutes.js';
import healthRoutes from './src/routes/healthRoutes.js';
import tenantRoutes from './src/routes/tenantRoutes.js';
import { closeAllTenantPools } from './src/services/tenantConnectionManager.js';
import { initSocketHandler } from './src/socket/socketHandler.js';
import {
  getWhatsAppStatus,
  initWhatsAppConnection,
  shutdownWhatsAppConnection,
} from './src/whatsapp/connection.js';
import { hasSavedSession } from './src/whatsapp/session.js';
import { getQueueProgress, stopMessageBatch } from './src/queue/messageQueue.js';

const PORT = Number(process.env.PORT) || 5000;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

const app = express();
app.use(
  cors({
    origin: [FRONTEND_ORIGIN, 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'mini-whatsapp-sender-backend' });
});

app.use('/api', whatsappRoutes);
app.use('/api', aiRoutes);
app.use('/api', healthRoutes);
app.use('/api', tenantRoutes);

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: [FRONTEND_ORIGIN, 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
  },
});

initSocketHandler(io, {
  getWhatsAppStatus,
  getQueueProgress,
});

httpServer.listen(PORT, () => {
  console.log(`Mini WhatsApp Sender backend listening on http://localhost:${PORT}`);

  if (hasSavedSession()) {
    console.log('Saved WhatsApp session found in auth_info/. Restoring connection...');
    initWhatsAppConnection({ isReconnect: true }).catch((err) => {
      console.error('Failed to restore saved WhatsApp session:', err.message);
    });
  }
});

function handleShutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  stopMessageBatch();
  shutdownWhatsAppConnection();
  closeAllTenantPools().catch(() => {});
  io.close(() => {
    httpServer.close(() => {
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));
