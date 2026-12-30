import { Send, Loader2 } from 'lucide-react';

export default function AIMessageInput({ value, onChange, onSend, isLoading }) {
  const canSend = value.trim().length > 0 && !isLoading;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (canSend) {
      onSend();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  return (
    <form className="ai-input-form" onSubmit={handleSubmit}>
      <div className="ai-input-row">
        <textarea
          className="ai-textarea"
          placeholder="Ask Gemini AI a question..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          aria-label="AI message input"
        />
        <button
          type="submit"
          className="btn btn-primary ai-send-btn"
          disabled={!canSend}
        >
          {isLoading ? (
            <>
              <Loader2 size={16} className="spin" />
              Sending...
            </>
          ) : (
            <>
              <Send size={16} />
              Send
            </>
          )}
        </button>
      </div>
      <span className="ai-input-hint">Press Enter to send, Shift + Enter for a new line.</span>
    </form>
  );
}
