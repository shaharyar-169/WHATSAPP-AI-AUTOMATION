import { QRCodeSVG } from 'qrcode.react';
import {
  Smartphone,
  QrCode,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  AlertTriangle,
  Loader2,
} from 'lucide-react';

const STATUS_META = {
  disconnected: { label: 'Disconnected', className: 'status-disconnected' },
  connecting: { label: 'Connecting', className: 'status-connecting' },
  qr_ready: { label: 'Scan QR Code', className: 'status-qr_ready' },
  connected: { label: 'Connected', className: 'status-connected' },
  reconnecting: { label: 'Reconnecting', className: 'status-reconnecting' },
};

export default function WhatsAppConnection({
  status,
  qrCode,
  qrExpired,
  user,
  isActionLoading,
  onConnect,
  onDisconnect,
}) {
  const meta = STATUS_META[status] || STATUS_META.disconnected;
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting' || status === 'reconnecting';
  const canConnect = status === 'disconnected' || qrExpired;
  const canDisconnect = status !== 'disconnected';

  return (
    <section className="card" aria-labelledby="wa-connection-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <Smartphone size={18} />
          </div>
          <div>
            <h2 id="wa-connection-title" className="card-title">
              WhatsApp Connection
            </h2>
            <p className="card-subtitle">Link your personal WhatsApp account</p>
          </div>
        </div>

        <span className={`status-badge ${meta.className}`}>
          <span className="status-dot" />
          {meta.label}
        </span>
      </div>

      <div className="card-body">
        {isConnected && (
          <div className="connection-info-box">
            <div className="connection-info-row">
              <span className="connection-info-label">Account Name</span>
              <span className="connection-info-value">{user?.name || 'Shaharyar'}</span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Connected Number</span>
              <span className="connection-info-value">
                {user?.phone ? `+${user.phone}` : 'Active Session'}
              </span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Session State</span>
              <span className="connection-info-value" style={{ color: 'var(--wa-green)' }}>
                Ready to send
              </span>
            </div>
          </div>
        )}

        {qrExpired && status !== 'connected' && (
          <div className="alert-box alert-warning" role="alert">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>QR code expired.</strong> Click &ldquo;Generate New QR&rdquo; to request a
              fresh QR code and scan it with WhatsApp.
            </div>
          </div>
        )}

        {status === 'reconnecting' && (
          <div className="alert-box alert-info" role="status">
            <RefreshCw size={16} className="spin" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>Reconnecting to WhatsApp servers using your saved session...</div>
          </div>
        )}

        {status === 'connecting' && !qrCode && (
          <div className="alert-box alert-info" role="status">
            <Loader2 size={16} className="spin" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>Initializing WhatsApp session and generating QR code...</div>
          </div>
        )}

        {status === 'disconnected' && !qrExpired && (
          <div className="alert-box alert-info">
            <WifiOff size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              WhatsApp is currently disconnected. Click <strong>Connect WhatsApp</strong> to
              generate a QR code.
            </div>
          </div>
        )}

        {qrCode && !isConnected && !qrExpired && (
          <div className="qr-container">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.875rem' }}>
              <QrCode size={16} />
              <span>Scan with WhatsApp</span>
            </div>
            <div className="qr-frame">
              <QRCodeSVG value={qrCode} size={200} level="M" includeMargin />
            </div>
            <p className="qr-hint">
              Open WhatsApp on your phone &rarr; <strong>Linked Devices</strong> &rarr;{' '}
              <strong>Link a Device</strong> and scan this code.
            </p>
          </div>
        )}

        <div className="connection-actions" style={{ marginTop: qrCode ? 16 : 0 }}>
          {canConnect && (
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={onConnect}
              disabled={isActionLoading || isConnecting}
            >
              {isActionLoading || isConnecting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Connecting...
                </>
              ) : (
                <>
                  <Wifi size={16} />
                  {qrExpired ? 'Generate New QR' : 'Connect WhatsApp'}
                </>
              )}
            </button>
          )}

          {canDisconnect && (
            <button
              type="button"
              className={isConnected ? 'btn btn-danger btn-full' : 'btn btn-outline btn-full'}
              onClick={onDisconnect}
              disabled={isActionLoading}
            >
              <LogOut size={16} />
              Disconnect WhatsApp
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
