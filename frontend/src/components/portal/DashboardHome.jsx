import {
  Smartphone,
  Sparkles,
  Activity,
  ArrowRight,
  MessageCircle,
  Settings,
} from 'lucide-react';

const STATUS_LABELS = {
  disconnected: 'Disconnected',
  connecting: 'Connecting...',
  qr_ready: 'Waiting for QR Scan',
  connected: 'Connected',
  reconnecting: 'Reconnecting...',
};

export default function DashboardHome({ waStatus, waUser, progress, onNavigate }) {
  const isConnected = waStatus === 'connected';
  const hasBatch = progress && progress.total > 0;

  return (
    <div className="portal-dashboard">
      <section className="card portal-welcome-card">
        <div className="portal-welcome-content">
          <div>
            <h2 className="portal-welcome-title">Welcome back, Shaharyar</h2>
            <p className="portal-welcome-subtitle">
              Manage your WhatsApp sequential messaging and Gemini AI assistant from one
              unified business portal.
            </p>
          </div>
          <div className="portal-welcome-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onNavigate('whatsapp-sender')}
            >
              <MessageCircle size={16} />
              Open WhatsApp Sender
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => onNavigate('ai-assistant')}
            >
              <Sparkles size={16} />
              Open AI Assistant
            </button>
          </div>
        </div>
      </section>

      <div className="portal-overview-grid">
        <section className="card portal-overview-card">
          <div className="portal-overview-top">
            <div className="card-icon">
              <Smartphone size={18} />
            </div>
            <span
              className={`status-badge ${
                isConnected ? 'status-connected' : 'status-disconnected'
              }`}
            >
              <span className="status-dot" />
              {STATUS_LABELS[waStatus] || 'Disconnected'}
            </span>
          </div>
          <h3 className="portal-overview-title">WhatsApp Session</h3>
          <p className="portal-overview-desc">
            {isConnected
              ? `Active session${waUser?.phone ? ` (+${waUser.phone})` : ''}. Ready to send sequential messages.`
              : 'Connect your personal WhatsApp account via QR code to start sending.'}
          </p>
          <button
            type="button"
            className="portal-link-btn"
            onClick={() => onNavigate('whatsapp-sender')}
          >
            Go to WhatsApp Sender
            <ArrowRight size={15} />
          </button>
        </section>

        <section className="card portal-overview-card">
          <div className="portal-overview-top">
            <div className="card-icon">
              <Sparkles size={18} />
            </div>
            <span className="status-badge status-connected">Ready</span>
          </div>
          <h3 className="portal-overview-title">Gemini AI Assistant</h3>
          <p className="portal-overview-desc">
            Interactive AI chatbot supporting Business and Personal assistant modes powered by
            Gemini Flash-Lite.
          </p>
          <button
            type="button"
            className="portal-link-btn"
            onClick={() => onNavigate('ai-assistant')}
          >
            Launch AI Assistant
            <ArrowRight size={15} />
          </button>
        </section>

        <section className="card portal-overview-card">
          <div className="portal-overview-top">
            <div className="card-icon">
              <Activity size={18} />
            </div>
            <span className="status-badge status-disconnected" style={{ textTransform: 'capitalize' }}>
              {hasBatch ? progress.status : 'Idle'}
            </span>
          </div>
          <h3 className="portal-overview-title">Message Queue</h3>
          <p className="portal-overview-desc">
            {hasBatch
              ? `Last batch: ${progress.sent} sent, ${progress.failed} failed, ${progress.pending} pending out of ${progress.total}.`
              : 'No active sending batch. Sequential queue enforces a 60-second interval between sends.'}
          </p>
          <button
            type="button"
            className="portal-link-btn"
            onClick={() => onNavigate('whatsapp-sender')}
          >
            View Sending Progress
            <ArrowRight size={15} />
          </button>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon">
              <Settings size={18} />
            </div>
            <div>
              <h3 className="card-title">Quick Module Shortcuts</h3>
              <p className="card-subtitle">Jump directly to any portal workspace</p>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="portal-shortcuts-grid">
            <button
              type="button"
              className="portal-shortcut-item"
              onClick={() => onNavigate('whatsapp-sender')}
            >
              <MessageCircle size={18} />
              <div>
                <div className="portal-shortcut-title">WhatsApp Sender</div>
                <div className="portal-shortcut-sub">QR connection, recipients &amp; 60s queue</div>
              </div>
              <ArrowRight size={16} />
            </button>

            <button
              type="button"
              className="portal-shortcut-item"
              onClick={() => onNavigate('ai-assistant')}
            >
              <Sparkles size={18} />
              <div>
                <div className="portal-shortcut-title">AI Assistant</div>
                <div className="portal-shortcut-sub">Business &amp; Personal Gemini chat</div>
              </div>
              <ArrowRight size={16} />
            </button>

            <button
              type="button"
              className="portal-shortcut-item"
              onClick={() => onNavigate('settings')}
            >
              <Settings size={18} />
              <div>
                <div className="portal-shortcut-title">Portal Settings</div>
                <div className="portal-shortcut-sub">Session, AI model &amp; queue overview</div>
              </div>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
