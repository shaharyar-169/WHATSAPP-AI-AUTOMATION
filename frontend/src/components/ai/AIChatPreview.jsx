import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles, Trash2, AlertCircle } from 'lucide-react';
import AIMessageList from './AIMessageList';
import AIMessageInput from './AIMessageInput';
import { fetchAIWelcome, sendAIChatMessage } from '../../services/aiApi';
import { useWorkspace } from '../../context/WorkspaceContext';
import './AIChatPreview.css';

const CONVERSATIONS_STORAGE_KEY = 'wa_portal_ai_conversations';
const CHAT_SESSION_ID = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

function loadStoredConversations() {
  try {
    const raw = sessionStorage.getItem(CONVERSATIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function AIChatPreview({ onPrepareCampaign }) {
  const {
    activeWorkspace,
    activeBusinessId,
    loading: workspaceLoading,
    error: workspaceError,
  } = useWorkspace();

  const [conversationsByWorkspace, setConversationsByWorkspace] = useState(
    loadStoredConversations
  );
  const [assistantType, setAssistantType] = useState('business');
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const activeBusinessIdRef = useRef(activeBusinessId);
  const sendSeqRef = useRef(0);
  const welcomeSeqRef = useRef(0);

  useEffect(() => {
    activeBusinessIdRef.current = activeBusinessId;
    setError('');
    setIsLoading(false);
  }, [activeBusinessId]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        CONVERSATIONS_STORAGE_KEY,
        JSON.stringify(conversationsByWorkspace)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [conversationsByWorkspace]);

  const loadWelcomeIfEmpty = useCallback(async (businessId) => {
    const seq = ++welcomeSeqRef.current;
    try {
      const data = await fetchAIWelcome({ businessId });
      if (seq !== welcomeSeqRef.current || businessId !== activeBusinessIdRef.current) {
        return;
      }

      const welcomeMsg = {
        id: `welcome-${businessId}-${Date.now()}`,
        role: 'assistant',
        text: data.welcomeMessage,
        timestamp: new Date().toISOString(),
        isWelcome: true,
      };

      setConversationsByWorkspace((prev) => {
        const existing = prev[businessId];
        if (Array.isArray(existing) && existing.length > 0) {
          return prev;
        }
        return {
          ...prev,
          [businessId]: [welcomeMsg],
        };
      });
    } catch (err) {
      if (seq !== welcomeSeqRef.current || businessId !== activeBusinessIdRef.current) {
        return;
      }
      setError(err?.message || 'Unable to load assistant welcome message.');
    }
  }, []);

  useEffect(() => {
    if (!activeBusinessId || workspaceLoading || workspaceError) return;

    const existing = conversationsByWorkspace[activeBusinessId];
    if (!Array.isArray(existing) || existing.length === 0) {
      loadWelcomeIfEmpty(activeBusinessId);
    }
  }, [
    activeBusinessId,
    workspaceLoading,
    workspaceError,
    conversationsByWorkspace,
    loadWelcomeIfEmpty,
  ]);

  const messages = activeBusinessId ? conversationsByWorkspace[activeBusinessId] || [] : [];
  const displayedError = workspaceError || error;
  const isWorkspaceReady = Boolean(activeBusinessId && activeWorkspace && !workspaceError);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading || !isWorkspaceReady) return;

    const targetBusinessId = activeBusinessId;
    const seq = ++sendSeqRef.current;
    const historySnapshot = (conversationsByWorkspace[targetBusinessId] || []).slice(-10);

    const userMsg = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    setError('');
    setInput('');
    setConversationsByWorkspace((prev) => ({
      ...prev,
      [targetBusinessId]: [...(prev[targetBusinessId] || []), userMsg],
    }));
    setIsLoading(true);

    try {
      const data = await sendAIChatMessage({
        message: trimmed,
        assistantType,
        businessId: targetBusinessId,
        history: historySnapshot,
        sessionId: CHAT_SESSION_ID,
      });

      // Discard stale response if user switched workspaces while request was pending
      if (seq !== sendSeqRef.current || targetBusinessId !== activeBusinessIdRef.current) {
        return;
      }

      const aiMsg = {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: data.reply || '',
        timestamp: new Date().toISOString(),
      };

      setConversationsByWorkspace((prev) => ({
        ...prev,
        [targetBusinessId]: [...(prev[targetBusinessId] || []), aiMsg],
      }));

      if (data.action?.action === 'prepare_whatsapp_campaign' && typeof onPrepareCampaign === 'function') {
        onPrepareCampaign(data.action);
      }
    } catch (err) {
      if (seq !== sendSeqRef.current || targetBusinessId !== activeBusinessIdRef.current) {
        return;
      }
      setError(err?.message || 'Failed to get response from Gemini AI.');
    } finally {
      if (seq === sendSeqRef.current && targetBusinessId === activeBusinessIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleClear = () => {
    if (isLoading || !activeBusinessId) return;
    setError('');
    setConversationsByWorkspace((prev) => ({
      ...prev,
      [activeBusinessId]: [],
    }));
  };

  const assistantTitle = activeWorkspace
    ? `${activeWorkspace.business_name} AI Assistant`
    : 'AI Assistant';

  const assistantSubtitle = activeWorkspace
    ? `${activeWorkspace.business_name} · ${activeWorkspace.business_type} · Gemini Flash-Lite`
    : workspaceLoading
    ? 'Loading selected business workspace...'
    : 'No active business workspace selected';

  const assistantLabel = activeWorkspace
    ? `${activeWorkspace.business_name} AI`
    : 'Gemini AI';

  return (
    <section className="card ai-chat-card" aria-labelledby="ai-chat-title">
      <div className="card-header">
        <div className="card-title-group">
          <div className="card-icon">
            <Sparkles size={18} />
          </div>
          <div>
            <h2 id="ai-chat-title" className="card-title">
              {assistantTitle}
            </h2>
            <p className="card-subtitle">{assistantSubtitle}</p>
          </div>
        </div>

        <div className="ai-header-controls">
          <div className="ai-mode-toggle" role="group" aria-label="Assistant type">
            <button
              type="button"
              className={`ai-mode-btn ${assistantType === 'business' ? 'active' : ''}`}
              onClick={() => setAssistantType('business')}
              disabled={isLoading || !isWorkspaceReady}
            >
              Business
            </button>
            <button
              type="button"
              className={`ai-mode-btn ${assistantType === 'personal' ? 'active' : ''}`}
              onClick={() => setAssistantType('personal')}
              disabled={isLoading || !isWorkspaceReady}
            >
              Personal
            </button>
          </div>

          <button
            type="button"
            className="ai-clear-btn"
            onClick={handleClear}
            disabled={isLoading || !activeBusinessId || (messages.length === 0 && !error)}
            title="Clear chat"
          >
            <Trash2 size={14} />
            Clear
          </button>
        </div>
      </div>

      <div className="ai-chat-body">
        <AIMessageList
          messages={messages}
          isLoading={isLoading}
          assistantLabel={assistantLabel}
        />

        {displayedError && (
          <div className="ai-error-banner" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{displayedError}</span>
          </div>
        )}

        <AIMessageInput
          value={input}
          onChange={setInput}
          onSend={handleSend}
          isLoading={isLoading || !isWorkspaceReady}
        />
      </div>
    </section>
  );
}
