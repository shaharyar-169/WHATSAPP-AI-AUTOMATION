import { MessageSquare, Send, Clock, Loader2 } from 'lucide-react';

const MAX_CHARS = 4096;

export default function MessageComposer({
  message,
  onChange,
  onSend,
  isConnected,
  isSending,
  isSubmitting,
  recipientsValid,
  validRecipientCount,
}) {
  const trimmedLength = message.trim().length;
  const isMessageValid = trimmedLength > 0 && message.length <= MAX_CHARS;
  const canSend = isConnected && !isSending && !isSubmitting && recipientsValid && isMessageValid;

  let disabledReason = '';
  if (!isConnected) {
    disabledReason = 'Connect WhatsApp before sending messages.';
  } else if (isSending) {
    disabledReason = 'A sending batch is currently in progress.';
  } else if (!recipientsValid) {
    disabledReason = 'Enter at least one valid, non-duplicate recipient number.';
  } else if (!isMessageValid) {
    disabledReason = 'Write a message to enable sending.';
  }

  return (
    <section className="card" aria-labelledby="composer-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <MessageSquare size={18} />
          </div>
          <div>
            <h2 id="composer-title" className="card-title">
              Message Composer
            </h2>
            <p className="card-subtitle">Write the message to deliver sequentially</p>
          </div>
        </div>
      </div>

      <div className="card-body">
        <div className="composer-layout">
          <div>
            <label htmlFor="message-input" className="field-label" style={{ display: 'block', marginBottom: 6 }}>
              Message Text
            </label>
            <textarea
              id="message-input"
              className="message-textarea"
              placeholder="Type your WhatsApp message here..."
              value={message}
              maxLength={MAX_CHARS}
              disabled={isSending}
              onChange={(e) => onChange(e.target.value)}
            />
            <div className="composer-meta">
              <span>{trimmedLength === 0 ? 'Required' : 'Ready'}</span>
              <span>
                {message.length} / {MAX_CHARS} characters
              </span>
            </div>
          </div>

          <div className="preview-panel" aria-label="Message preview">
            <div className="preview-label">WhatsApp Preview</div>
            <div className="wa-bubble">
              {trimmedLength > 0 ? (
                message
              ) : (
                <span className="wa-bubble-empty">Your message preview will appear here...</span>
              )}
              <span className="wa-bubble-time">Now</span>
            </div>
          </div>
        </div>

        <div className="composer-footer">
          <div className="composer-note">
            <Clock size={15} />
            <span>
              {disabledReason ||
                `Will send to ${validRecipientCount} recipient${
                  validRecipientCount === 1 ? '' : 's'
                } with a 60s interval between each.`}
            </span>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSend}
            onClick={onSend}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="spin" />
                Starting...
              </>
            ) : (
              <>
                <Send size={16} />
                Send Messages
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
