import { useEffect, useState } from 'react';
import { Activity, StopCircle, Clock, CheckCircle2, XCircle, Loader2, Ban } from 'lucide-react';

const ITEM_STATUS_MAP = {
  pending: { label: 'Pending', className: 'status-disconnected' },
  sending: { label: 'Sending...', className: 'status-sending' },
  sent: { label: 'Sent', className: 'status-connected' },
  failed: { label: 'Failed', className: 'status-failed' },
  skipped: { label: 'Skipped', className: 'status-disconnected' },
  cancelled: { label: 'Cancelled', className: 'status-cancelled' },
};

export default function SendingProgress({ progress, onStop, isStopping }) {
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    if (!progress?.nextSendAt || progress.status !== 'running') {
      setSecondsRemaining(0);
      return;
    }

    const updateCountdown = () => {
      const diffMs = new Date(progress.nextSendAt).getTime() - Date.now();
      setSecondsRemaining(Math.max(0, Math.ceil(diffMs / 1000)));
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 500);
    return () => clearInterval(timer);
  }, [progress?.nextSendAt, progress?.status]);

  const hasBatch = progress && progress.total > 0;
  const isRunning = progress?.status === 'running';
  const completedCount = (progress?.sent || 0) + (progress?.failed || 0);
  const percent = hasBatch ? Math.round((completedCount / progress.total) * 100) : 0;

  return (
    <section className="card" aria-labelledby="progress-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <Activity size={18} />
          </div>
          <div>
            <h2 id="progress-title" className="card-title">
              Sending Progress
            </h2>
            <p className="card-subtitle">Live sequential queue status (60-second interval)</p>
          </div>
        </div>

        {isRunning && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={onStop}
            disabled={isStopping}
          >
            {isStopping ? (
              <>
                <Loader2 size={16} className="spin" />
                Stopping...
              </>
            ) : (
              <>
                <StopCircle size={16} />
                Stop Sending
              </>
            )}
          </button>
        )}
      </div>

      <div className="card-body">
        {!hasBatch ? (
          <div className="empty-state">
            No active or recent sending batch. Enter recipients and a message above to start.
          </div>
        ) : (
          <>
            <div className="stats-grid">
              <div className="stat-box">
                <div className="stat-label">Total</div>
                <div className="stat-value">{progress.total}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Sent</div>
                <div className="stat-value success">{progress.sent}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Failed</div>
                <div className="stat-value danger">{progress.failed}</div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Pending</div>
                <div className="stat-value warning">{progress.pending}</div>
              </div>
            </div>

            <div className="progress-bar-wrap">
              <div className="progress-bar-header">
                <span>
                  Batch Status:{' '}
                  <strong style={{ textTransform: 'capitalize' }}>{progress.status}</strong>
                </span>
                <span>{percent}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${percent}%` }} />
              </div>
            </div>

            {isRunning && (
              <div className="schedule-banner">
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Currently processing: </span>
                  <strong>{progress.currentRecipient || 'Waiting for next interval'}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={15} style={{ color: 'var(--wa-green)' }} />
                  {progress.nextSendAt && secondsRemaining > 0 ? (
                    <span>
                      Next send in <strong>{secondsRemaining}s</strong> (
                      {new Date(progress.nextSendAt).toLocaleTimeString()})
                    </span>
                  ) : (
                    <span>Processing send attempt...</span>
                  )}
                </div>
              </div>
            )}

            <div className="recipient-status-list">
              {progress.items.map((item, idx) => {
                const badge = ITEM_STATUS_MAP[item.status] || ITEM_STATUS_MAP.pending;
                const statusTimestamp =
                  item.status === 'sent'
                    ? item.sentAt
                    : item.status === 'failed'
                    ? item.failedAt
                    : item.sentAt || item.failedAt || null;

                return (
                  <div
                    className="recipient-status-item"
                    key={`${item.recipient}-${idx}`}
                    style={{ alignItems: 'flex-start' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="recipient-number">
                        #{idx + 1}
                        {item.customerName ? ` · ${item.customerName} | ` : ' · '}
                        {item.recipient}
                      </div>
                      {item.error && <div className="recipient-error-text">{item.error}</div>}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        flexShrink: 0,
                      }}
                    >
                      <span className={`status-badge ${badge.className}`} style={{ whiteSpace: 'nowrap' }}>
                        {item.status === 'sending' && <Loader2 size={12} className="spin" />}
                        {item.status === 'sent' && <CheckCircle2 size={12} />}
                        {item.status === 'failed' && <XCircle size={12} />}
                        {item.status === 'cancelled' && <Ban size={12} />}
                        {badge.label}
                      </span>
                      {statusTimestamp && (
                        <span
                          style={{
                            fontSize: '10px',
                            color: 'var(--text-muted)',
                            marginTop: '3px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {new Date(statusTimestamp).toLocaleString(undefined, {
                            year: 'numeric',
                            month: 'numeric',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true,
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
