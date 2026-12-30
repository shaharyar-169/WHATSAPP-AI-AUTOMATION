import { useState } from 'react';
import { Sparkles, Trash2, AlertCircle } from 'lucide-react';
import AIMessageList from './AIMessageList';
import AIMessageInput from './AIMessageInput';
import { sendAIChatMessage } from '../../services/aiApi';
import './AIChatPreview.css';

export default function AIChatPreview() {
  const [messages, setMessages] = useState([]);
  const [assistantType, setAssistantType] = useState('business');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    setError('');
    setInput('');
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const data = await sendAIChatMessage({
        message: trimmed,
        assistantType,
      });

      const aiMsg = {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: data.reply || '',
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setError(err?.message || 'Failed to get response from Gemini AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    if (isLoading) return;
    setMessages([]);
    setError('');
  };

  return (
    <section className="card ai-chat-card" aria-labelledby="ai-chat-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <Sparkles size={18} />
          </div>
          <div>
            <h2 id="ai-chat-title" className="card-title">
              AI Assistant Chat
            </h2>
            <p className="card-subtitle">Powered by Gemini Flash-Lite</p>
          </div>
        </div>

        <div className="ai-header-controls">
          <div className="ai-mode-toggle" role="group" aria-label="Assistant type">
            <button
              type="button"
              className={`ai-mode-btn ${assistantType === 'business' ? 'active' : ''}`}
              onClick={() => setAssistantType('business')}
              disabled={isLoading}
            >
              Business
            </button>
            <button
              type="button"
              className={`ai-mode-btn ${assistantType === 'personal' ? 'active' : ''}`}
              onClick={() => setAssistantType('personal')}
              disabled={isLoading}
            >
              Personal
            </button>
          </div>

          <button
            type="button"
            className="ai-clear-btn"
            onClick={handleClear}
            disabled={isLoading || (messages.length === 0 && !error)}
            title="Clear chat"
          >
            <Trash2 size={14} />
            Clear
          </button>
        </div>
      </div>

      <div className="ai-chat-body">
        <AIMessageList messages={messages} isLoading={isLoading} />

        {error && (
          <div className="ai-error-banner" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <AIMessageInput
          value={input}
          onChange={setInput}
          onSend={handleSend}
          isLoading={isLoading}
        />
      </div>
    </section>
  );
}
