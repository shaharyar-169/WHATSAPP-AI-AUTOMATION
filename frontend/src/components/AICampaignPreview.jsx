import { useState } from 'react';
import {
  Sparkles,
  Trash2,
  Send,
  X,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Wand2,
} from 'lucide-react';

const CAMPAIGN_LABELS = {
  installment_reminder: 'Installment Reminder',
  payment_reminder: 'Payment Reminder',
  general_reminder: 'Customer Reminder',
};

export default function AICampaignPreview({
  campaign,
  isConnected,
  isSending,
  onUpdateRecipients,
  onCancelCampaign,
  onRevalidate,
  onConfirmSend,
}) {
  const [templateText, setTemplateText] = useState(
    'Assalam-o-Alaikum {customerName},\n\n{businessName} ki taraf se yaad-dihani hai ke aapki pending installment {overdueAmount} hai.\n\nShukriya.'
  );
  const [showTemplateBar, setShowTemplateBar] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [warnings, setWarnings] = useState([]);
  const [actionError, setActionError] = useState('');

  if (!campaign) return null;

  const recipients = campaign.recipients || [];
  const activeRecipients = recipients.filter((r) => !r.skip);

  const handleMessageEdit = (idx, nextMessage) => {
    const next = recipients.map((r, i) => (i === idx ? { ...r, message: nextMessage } : r));
    onUpdateRecipients(next);
  };

  const handleRemoveRecipient = (idx) => {
    const next = recipients.filter((_, i) => i !== idx);
    onUpdateRecipients(next);
  };

  const handleApplyTemplate = () => {
    if (!templateText.trim()) return;
    const next = recipients.map((r) => {
      const amountStr =
        Number.isFinite(Number(r.context?.overdueAmount)) && Number(r.context?.overdueAmount) > 0
          ? `PKR ${Number(r.context.overdueAmount).toLocaleString('en-US')}`
          : '';
      const filled = templateText
        .replace(/\{customerName\}/g, r.customerName || 'Customer')
        .replace(/\{businessName\}/g, campaign.businessName || '')
        .replace(/\{overdueAmount\}/g, amountStr)
        .replace(/\{dueDate\}/g, r.context?.dueDate || '');
      return { ...r, message: filled.trim() };
    });
    onUpdateRecipients(next);
    setShowTemplateBar(false);
  };

  const handleOpenConfirm = async () => {
    if (isRevalidating || isSubmitting || !isConnected || isSending) return;
    setIsRevalidating(true);
    setWarnings([]);
    setActionError('');
    try {
      const res = await onRevalidate(campaign.campaignId, recipients);
      if (res?.recipients) {
        onUpdateRecipients(res.recipients);
      }
      setWarnings(res?.warnings || []);
      setConfirmOpen(true);
    } catch (err) {
      const msg = err?.message || 'Failed to validate campaign recipients.';
      console.error('[AICampaignPreview] Revalidation failed:', err);
      setActionError(msg);
    } finally {
      setIsRevalidating(false);
    }
  };

  const handleFinalConfirm = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setActionError('');
    try {
      await onConfirmSend(campaign.campaignId, recipients);
      setConfirmOpen(false);
    } catch (err) {
      const msg = err?.message || 'Failed to start campaign sending.';
      console.error('[AICampaignPreview] Campaign send failed:', err);
      setActionError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSend =
    isConnected &&
    !isSending &&
    !isRevalidating &&
    !isSubmitting &&
    activeRecipients.length > 0 &&
    activeRecipients.every((r) => r.message && r.message.trim().length > 0);

  return (
    <section className="card campaign-preview-card" aria-labelledby="ai-campaign-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <Sparkles size={18} />
          </div>
          <div>
            <h2 id="ai-campaign-title" className="card-title">
              AI WhatsApp Campaign &middot; {campaign.businessName}
            </h2>
            <p className="card-subtitle">
              {CAMPAIGN_LABELS[campaign.campaignType] || 'Customer Campaign'} &middot;{' '}
              {activeRecipients.length} ready recipient(s)
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '7px 12px', fontSize: '0.8rem' }}
            onClick={() => setShowTemplateBar((prev) => !prev)}
            disabled={isSending}
          >
            <Wand2 size={14} />
            Template
          </button>
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '7px 12px', fontSize: '0.8rem' }}
            onClick={onCancelCampaign}
            disabled={isSending}
          >
            <X size={14} />
            Cancel Campaign
          </button>
        </div>
      </div>

      <div className="card-body">
        {showTemplateBar && (
          <div className="campaign-template-box">
            <div className="campaign-template-header">
              <span>Apply Common Template (Placeholders: <code>{'{customerName}'}</code>, <code>{'{overdueAmount}'}</code>, <code>{'{dueDate}'}</code>, <code>{'{businessName}'}</code>)</span>
            </div>
            <textarea
              className="message-textarea"
              style={{ minHeight: 84 }}
              value={templateText}
              onChange={(e) => setTemplateText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                onClick={() => setShowTemplateBar(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                onClick={handleApplyTemplate}
              >
                Apply to All
              </button>
            </div>
          </div>
        )}

        {recipients.length === 0 ? (
          <div className="empty-state">All recipients were removed from this campaign.</div>
        ) : (
          <div className="campaign-recipient-list">
            {recipients.map((item, idx) => (
              <div
                key={`${item.mobile}-${idx}`}
                className={`campaign-recipient-item ${item.skip ? 'is-skipped' : ''}`}
              >
                <div className="campaign-recipient-top">
                  <div className="campaign-recipient-meta">
                    <span className="campaign-recipient-name">
                      #{idx + 1} &middot; {item.customerName}
                    </span>
                    {item.customerCode && (
                      <code className="ai-code-chip">{item.customerCode}</code>
                    )}
                    <span className="campaign-recipient-phone">{item.mobile}</span>
                    {item.city && <span className="campaign-recipient-city">{item.city}</span>}
                    {Number.isFinite(Number(item.context?.overdueAmount)) &&
                      Number(item.context?.overdueAmount) > 0 && (
                        <span className="status-badge status-failed">
                          Overdue: PKR {Number(item.context.overdueAmount).toLocaleString('en-US')}
                        </span>
                      )}
                    {item.skip && (
                      <span className="status-badge status-disconnected">
                        Skipped: {item.skipReason}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="ai-clear-btn"
                    onClick={() => handleRemoveRecipient(idx)}
                    disabled={isSending}
                    title="Remove recipient"
                  >
                    <Trash2 size={13} />
                    Remove
                  </button>
                </div>

                <textarea
                  className="campaign-message-input"
                  rows={3}
                  value={item.message}
                  disabled={isSending || item.skip}
                  onChange={(e) => handleMessageEdit(idx, e.target.value)}
                />
              </div>
            ))}
          </div>
        )}

        {actionError && !confirmOpen && (
          <div className="alert-box alert-error" style={{ marginTop: 12 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{actionError}</span>
          </div>
        )}

        <div className="composer-footer">
          <div className="composer-note">
            {!isConnected ? (
              <>
                <AlertTriangle size={15} style={{ color: 'var(--warning)' }} />
                <span>Connect WhatsApp before confirming &amp; sending.</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={15} style={{ color: 'var(--wa-green)' }} />
                <span>
                  Review &amp; edit messages above. Sequential 60-second sending starts only after
                  confirmation.
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSend}
            onClick={handleOpenConfirm}
          >
            {isRevalidating ? (
              <>
                <Loader2 size={16} className="spin" />
                Validating...
              </>
            ) : (
              <>
                <Send size={16} />
                Confirm &amp; Send ({activeRecipients.length})
              </>
            )}
          </button>
        </div>
      </div>

      {confirmOpen && (
        <div className="portal-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
          <div className="portal-modal">
            <h3 id="confirm-dialog-title" className="portal-modal-title">
              Confirm WhatsApp Campaign
            </h3>
            <p className="portal-modal-text">
              Are you sure you want to send WhatsApp messages to{' '}
              <strong>{activeRecipients.length}</strong> selected customer(s) from{' '}
              <strong>{campaign.businessName}</strong>?
            </p>

            {warnings.length > 0 && (
              <div className="alert-box alert-warning" style={{ marginBottom: 14 }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Financial Revalidation Notices:</strong>
                  <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                    {warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {actionError && (
              <div className="alert-box alert-error" style={{ marginBottom: 14 }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{actionError}</span>
              </div>
            )}

            <div className="portal-modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setConfirmOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleFinalConfirm}
                disabled={isSubmitting || activeRecipients.length === 0}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Send size={16} />
                    Confirm &amp; Send
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
