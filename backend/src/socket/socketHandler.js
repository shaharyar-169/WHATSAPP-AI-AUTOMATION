let ioInstance = null;

export function initSocketHandler(io, { getWhatsAppStatus, getQueueProgress }) {
  ioInstance = io;

  io.on('connection', (socket) => {
    const waStatus = getWhatsAppStatus();
    socket.emit('whatsapp:status', {
      status: waStatus.status,
      user: waStatus.user,
    });

    if (waStatus.qrCode && waStatus.status === 'qr_ready') {
      socket.emit('whatsapp:qr', { qr: waStatus.qrCode });
    } else if (waStatus.qrExpired) {
      socket.emit('whatsapp:qr_expired');
    }

    const progress = getQueueProgress();
    if (progress && progress.total > 0) {
      socket.emit('queue:progress', progress);
    }
  });
}

export function emitEvent(eventName, payload) {
  if (ioInstance) {
    ioInstance.emit(eventName, payload);
  }
}
