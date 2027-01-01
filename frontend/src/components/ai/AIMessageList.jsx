import { useEffect, useRef } from 'react';
import { Bot, Loader2 } from 'lucide-react';
import AIResponseRenderer from './AIResponseRenderer';

export default function AIMessageList({
  messages,
  isLoading,
  assistantLabel = 'Gemini AI',
}) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  return (
    <div className="ai-message-list" role="log" aria-live="polite" aria-label="AI conversation">
      {messages.length === 0 && !isLoading ? (
        <div className="ai-empty-state">
          <div className="ai-empty-icon">
            <Bot size={20} />
          </div>
          <p className="ai-empty-title">Start a conversation</p>
          <p className="ai-empty-text">
            Choose Business or Personal mode above and ask {assistantLabel} anything.
          </p>
        </div>
      ) : (
        <>
          {messages.map((msg) => (
            <div key={msg.id} className={`ai-message-row ${msg.role}`}>
              <span className="ai-message-meta">
                {msg.role === 'user' ? 'You' : assistantLabel} &middot;{' '}
                {new Date(msg.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <div className={`ai-bubble ${msg.role}`}>
                {msg.role === 'assistant' ? (
                  <AIResponseRenderer text={msg.text} />
                ) : (
                  msg.text
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="ai-message-row assistant">
              <span className="ai-message-meta">{assistantLabel}</span>
              <div className="ai-bubble assistant ai-loading-bubble">
                <Loader2 size={15} className="spin" />
                <span>Generating response...</span>
              </div>
            </div>
          )}
        </>
      )}
      <div ref={endRef} />
    </div>
  );
}
