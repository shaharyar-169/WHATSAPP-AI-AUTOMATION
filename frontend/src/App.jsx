import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import Sidebar from './components/portal/Sidebar';
import TopHeader from './components/portal/TopHeader';
import DashboardHome from './components/portal/DashboardHome';
import SettingsView from './components/portal/SettingsView';
import WhatsAppConnection from './components/WhatsAppConnection';
import RecipientFields, { validateRecipients } from './components/RecipientFields';
import MessageComposer from './components/MessageComposer';
import SendingProgress from './components/SendingProgress';
import AICampaignPreview from './components/AICampaignPreview';
import AIChatPreview from './components/ai/AIChatPreview';
import { createSocketConnection, whatsappApi } from './services/whatsappApi';

const EMPTY_PROGRESS = {
  batchId: null,
  status: 'idle',
  total: 0,
  sent: 0,
  failed: 0,
  pending: 0,
  currentRecipient: null,
  nextSendAt: null,
  items: [],
};

function AppContent() {
  const { activeBusinessId } = useWorkspace();
  const [activePage, setActivePage] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [waStatus, setWaStatus] = useState('disconnected');
  const [qrCode, setQrCode] = useState(null);
  const [qrExpired, setQrExpired] = useState(false);
  const [waUser, setWaUser] = useState(null);
  const [isConnActionLoading, setIsConnActionLoading] = useState(false);

  const [recipients, setRecipients] = useState(['', '', '', '']);
  const [message, setMessage] = useState('');
  const [isSubmittingBatch, setIsSubmittingBatch] = useState(false);
  const [preparedCampaign, setPreparedCampaign] = useState(null);

  useEffect(() => {
    setPreparedCampaign(null);
  }, [activeBusinessId]);
  const [isStoppingBatch, setIsStoppingBatch] = useState(false);

  const [progress, setProgress] = useState(EMPTY_PROGRESS);
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const socketRef = useRef(null);

  const addToast = useCallback((text, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
    setNotifications((prev) => [{ id, text, type }, ...prev.slice(0, 9)]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    let mounted = true;

    const loadInitialState = async () => {
      try {
        const [statusRes, progressRes] = await Promise.all([
          whatsappApi.getWhatsAppStatus(),
          whatsappApi.getSendingProgress(),
        ]);
        if (!mounted) return;

        setWaStatus(statusRes.status || 'disconnected');
        setQrCode(statusRes.qrCode || null);
        setQrExpired(Boolean(statusRes.qrExpired));
        setWaUser(statusRes.user || null);

        if (progressRes && progressRes.total > 0) {
          setProgress(progressRes);
        }
      } catch {
        // Backend may still be starting up; Socket.IO will sync state once connected
      }
    };

    loadInitialState();

    const socket = createSocketConnection();
    socketRef.current = socket;

    socket.on('whatsapp:status', (payload) => {
      setWaStatus(payload.status);
      setWaUser(payload.user || null);
      if (payload.status === 'connected') {
        setQrCode(null);
        setQrExpired(false);
        addToast('WhatsApp connected successfully.', 'success');
      } else if (payload.status === 'disconnected') {
        setQrCode(null);
      }
    });

    socket.on('whatsapp:qr', (payload) => {
      setQrCode(payload.qr || null);
      setQrExpired(false);
      setWaStatus('qr_ready');
    });

    socket.on('whatsapp:qr_expired', () => {
      setQrCode(null);
      setQrExpired(true);
      setWaStatus('disconnected');
      addToast('QR code expired. Please generate a new QR code.', 'error');
    });

    socket.on('queue:started', (data) => {
      setProgress(data);
    });

    socket.on('queue:progress', (data) => {
      setProgress(data);
    });

    socket.on('queue:message_sent', (payload) => {
      addToast(`Message sent to ${payload.recipient}`, 'success');
    });

    socket.on('queue:message_failed', (payload) => {
      addToast(`Failed to send to ${payload.recipient}: ${payload.error}`, 'error');
    });

    socket.on('queue:completed', (data) => {
      setProgress(data);
      addToast(`Batch finished: ${data.sent} sent, ${data.failed} failed.`, 'info');
    });

    socket.on('queue:cancelled', (data) => {
      setProgress(data);
      addToast('Pending messages cancelled.', 'info');
    });

    return () => {
      mounted = false;
      socket.disconnect();
    };
  }, [addToast]);

  const handleConnect = async () => {
    setIsConnActionLoading(true);
    setQrExpired(false);
    try {
      const res = await whatsappApi.connectWhatsApp();
      setWaStatus(res.status || 'connecting');
      if (res.qrCode) setQrCode(res.qrCode);
    } catch (err) {
      addToast(err.message || 'Failed to initiate WhatsApp connection.', 'error');
    } finally {
      setIsConnActionLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setIsConnActionLoading(true);
    try {
      await whatsappApi.disconnectWhatsApp();
      setWaStatus('disconnected');
      setQrCode(null);
      setQrExpired(false);
      setWaUser(null);
      addToast('WhatsApp disconnected.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to disconnect WhatsApp.', 'error');
    } finally {
      setIsConnActionLoading(false);
    }
  };

  const { validRecipients, isValid: recipientsValid } = validateRecipients(recipients);
  const isSending = progress.status === 'running';

  const handleSendMessages = async () => {
    if (!recipientsValid || !message.trim()) return;
    setIsSubmittingBatch(true);
    try {
      const res = await whatsappApi.sendMessages({
        message: message.trim(),
        recipients: validRecipients,
      });
      if (res.progress) {
        setProgress(res.progress);
      }
      addToast(`Started sending to ${validRecipients.length} recipient(s).`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to start sending batch.', 'error');
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  const handleStopSending = async () => {
    setIsStoppingBatch(true);
    try {
      const res = await whatsappApi.stopSending();
      if (res.progress) {
        setProgress(res.progress);
      }
    } catch (err) {
      addToast(err.message || 'Failed to stop sending.', 'error');
    } finally {
      setIsStoppingBatch(false);
    }
  };

  const handleToggleSidebar = () => {
    if (window.innerWidth <= 960) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  };

  const handlePrepareCampaign = (actionPayload) => {
    if (!actionPayload || actionPayload.action !== 'prepare_whatsapp_campaign') return;
    setPreparedCampaign(actionPayload);
    setActivePage('whatsapp-sender');
    addToast(
      `Prepared WhatsApp campaign for ${actionPayload.recipients?.length || 0} recipient(s). Review and confirm before sending.`,
      'info'
    );
  };

  const handleRevalidateCampaign = async (campaignId, recipientsList) => {
    try {
      return await whatsappApi.revalidateCampaign({
        businessId: activeBusinessId,
        campaignId,
        recipients: recipientsList,
      });
    } catch (err) {
      const msg = err?.message || 'Failed to validate campaign recipients.';
      console.error('[App] Campaign revalidation error:', err);
      addToast(msg, 'error');
      throw err;
    }
  };

  const handleConfirmSendCampaign = async (campaignId, recipientsList) => {
    try {
      const res = await whatsappApi.sendCampaign({
        businessId: activeBusinessId,
        campaignId,
        recipients: recipientsList,
      });
      if (res.progress) {
        setProgress(res.progress);
      }
      setPreparedCampaign(null);
      addToast(res.message || 'Campaign sending started.', 'success');
      return res;
    } catch (err) {
      const msg = err?.message || 'Failed to start AI WhatsApp campaign.';
      console.error('[App] Campaign send error:', err);
      addToast(msg, 'error');
      throw err;
    }
  };

  return (
      <div className="portal-shell">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="portal-workspace">
        <TopHeader
          activePage={activePage}
          waStatus={waStatus}
          notifications={notifications}
          onToggleSidebar={handleToggleSidebar}
          onNavigate={setActivePage}
        />

        <main className="portal-main">
          {activePage === 'dashboard' && (
            <DashboardHome
              waStatus={waStatus}
              waUser={waUser}
              progress={progress}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'whatsapp-sender' && (
            <div className="dashboard-grid">
              <div className="left-column">
                <WhatsAppConnection
                  status={waStatus}
                  qrCode={qrCode}
                  qrExpired={qrExpired}
                  user={waUser}
                  isActionLoading={isConnActionLoading}
                  onConnect={handleConnect}
                  onDisconnect={handleDisconnect}
                />

                <SendingProgress
                  progress={progress}
                  onStop={handleStopSending}
                  isStopping={isStoppingBatch}
                />
              </div>

              <div className="right-column">
                {preparedCampaign && (
                  <AICampaignPreview
                    campaign={preparedCampaign}
                    isConnected={waStatus === 'connected'}
                    isSending={isSending}
                    onUpdateRecipients={(nextRecipients) =>
                      setPreparedCampaign((prev) =>
                        prev ? { ...prev, recipients: nextRecipients } : prev
                      )
                    }
                    onCancelCampaign={() => {
                      setPreparedCampaign(null);
                      addToast('AI campaign cancelled.', 'info');
                    }}
                    onRevalidate={handleRevalidateCampaign}
                    onConfirmSend={handleConfirmSendCampaign}
                  />
                )}

                <RecipientFields
                  recipients={recipients}
                  onChange={setRecipients}
                  disabled={isSending}
                />

                <MessageComposer
                  message={message}
                  onChange={setMessage}
                  onSend={handleSendMessages}
                  isConnected={waStatus === 'connected'}
                  isSending={isSending}
                  isSubmitting={isSubmittingBatch}
                  recipientsValid={recipientsValid}
                  validRecipientCount={validRecipients.length}
                />
              </div>
            </div>
          )}

          <div
            className="portal-ai-container"
            style={{ display: activePage === 'ai-assistant' ? 'block' : 'none' }}
          >
            <AIChatPreview onPrepareCampaign={handlePrepareCampaign} />
          </div>

          {activePage === 'settings' && (
            <SettingsView
              waStatus={waStatus}
              waUser={waUser}
              onNavigate={setActivePage}
            />
          )}
        </main>
      </div>

      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
              <span>{toast.text}</span>
              <button
                type="button"
                className="toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
      </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <AppContent />
    </WorkspaceProvider>
  );
}
