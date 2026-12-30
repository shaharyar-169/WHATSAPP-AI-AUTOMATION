import { User, Sparkles, Clock, ArrowRight } from 'lucide-react';

export default function SettingsView({ waStatus, waUser, onNavigate }) {
  return (
    <div className="portal-settings-grid">
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon">
              <User size={18} />
            </div>
            <div>
              <h2 className="card-title">Account &amp; WhatsApp Session</h2>
              <p className="card-subtitle">Current operator and Baileys connection state</p>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="connection-info-box" style={{ marginBottom: 16 }}>
            <div className="connection-info-row">
              <span className="connection-info-label">Operator</span>
              <span className="connection-info-value">Shaharyar</span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">WhatsApp Status</span>
              <span className="connection-info-value" style={{ textTransform: 'capitalize' }}>
                {waStatus.replace('_', ' ')}
              </span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Connected Number</span>
              <span className="connection-info-value">
                {waUser?.phone ? `+${waUser.phone}` : 'Not connected'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onNavigate('whatsapp-sender')}
          >
            Manage WhatsApp Connection
            <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="card-title">AI Assistant Configuration</h2>
              <p className="card-subtitle">Active Gemini backend integration</p>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="connection-info-box" style={{ marginBottom: 16 }}>
            <div className="connection-info-row">
              <span className="connection-info-label">Default Model</span>
              <span className="connection-info-value">gemini-3.5-flash-lite</span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Assistant Modes</span>
              <span className="connection-info-value">Business, Personal</span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Chat Endpoint</span>
              <span className="connection-info-value">POST /api/ai/chat</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onNavigate('ai-assistant')}
          >
            Open AI Assistant
            <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon">
              <Clock size={18} />
            </div>
            <div>
              <h2 className="card-title">Queue &amp; Delivery Policy</h2>
              <p className="card-subtitle">Backend sequential sending rules</p>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="connection-info-box" style={{ marginBottom: 0 }}>
            <div className="connection-info-row">
              <span className="connection-info-label">Send Interval</span>
              <span className="connection-info-value">60 seconds between recipients</span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Max Recipients</span>
              <span className="connection-info-value">4 per batch (1 required, 3 optional)</span>
            </div>
            <div className="connection-info-row">
              <span className="connection-info-label">Concurrency</span>
              <span className="connection-info-value">1 active batch at a time</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
