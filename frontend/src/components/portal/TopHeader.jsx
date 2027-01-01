import { useEffect, useRef, useState } from 'react';
import {
  PanelLeft,
  Bell,
  ChevronDown,
  User,
  LayoutDashboard,
  Settings,
  ChevronRight,
  Building2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  'ai-assistant': 'AI Assistant',
  'whatsapp-sender': 'WhatsApp Sender',
  settings: 'Settings',
};

const WA_STATUS_LABELS = {
  disconnected: { label: 'WA Disconnected', className: 'status-disconnected' },
  connecting: { label: 'WA Connecting', className: 'status-connecting' },
  qr_ready: { label: 'Scan QR', className: 'status-qr_ready' },
  connected: { label: 'WA Connected', className: 'status-connected' },
  reconnecting: { label: 'Reconnecting', className: 'status-reconnecting' },
};

export default function TopHeader({
  activePage,
  waStatus,
  notifications,
  onToggleSidebar,
  onNavigate,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const {
    availableWorkspaces,
    activeBusinessId,
    loading: workspaceLoading,
    error: workspaceError,
    switchWorkspace,
  } = useWorkspace();

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const pageTitle = PAGE_TITLES[activePage] || 'Dashboard';
  const waMeta = WA_STATUS_LABELS[waStatus] || WA_STATUS_LABELS.disconnected;

  return (
    <header className="portal-topbar">
      <div className="portal-topbar-left">
        <button
          type="button"
          className="portal-icon-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          title="Toggle sidebar"
        >
          <PanelLeft size={18} />
        </button>

        <div className="portal-page-heading">
          <div className="portal-breadcrumb">
            <span>Portal</span>
            <ChevronRight size={13} />
            <span>{pageTitle}</span>
          </div>
          <h1 className="portal-page-title">{pageTitle}</h1>
        </div>
      </div>

      <div className="portal-topbar-right">
        <div className="workspace-selector-wrap">
          <div className="workspace-selector">
            {workspaceLoading ? (
              <Loader2 size={15} className="spin" style={{ color: 'var(--wa-green)' }} />
            ) : (
              <Building2 size={15} style={{ color: 'var(--wa-green)' }} />
            )}
            <select
              className="workspace-select"
              aria-label="Active business workspace"
              value={activeBusinessId || ''}
              disabled={workspaceLoading || availableWorkspaces.length === 0}
              onChange={(e) => switchWorkspace(e.target.value)}
            >
              {availableWorkspaces.length === 0 ? (
                <option value="">
                  {workspaceLoading ? 'Loading workspaces...' : 'No workspaces'}
                </option>
              ) : (
                availableWorkspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.business_name} ({ws.business_type})
                  </option>
                ))
              )}
            </select>
          </div>
          {workspaceError && (
            <span className="workspace-error-pill" title={workspaceError} role="alert">
              <AlertCircle size={13} />
              <span>{workspaceError}</span>
            </span>
          )}
        </div>

        <span className={`status-badge ${waMeta.className}`}>
          <span className="status-dot" />
          {waMeta.label}
        </span>

        <div className="portal-dropdown-wrap" ref={notifRef}>
          <button
            type="button"
            className="portal-icon-btn"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            aria-expanded={notifOpen}
          >
            <Bell size={18} />
            {notifications.length > 0 && <span className="portal-notif-dot" />}
          </button>

          {notifOpen && (
            <div className="portal-dropdown portal-notif-dropdown" role="menu">
              <div className="portal-dropdown-header">Recent Activity</div>
              {notifications.length === 0 ? (
                <div className="portal-dropdown-empty">No recent notifications in this session.</div>
              ) : (
                <div className="portal-notif-list">
                  {notifications.slice(0, 5).map((item) => (
                    <div key={item.id} className="portal-notif-item">
                      <span className={`portal-notif-type ${item.type}`} />
                      <span>{item.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="portal-dropdown-wrap" ref={profileRef}>
          <button
            type="button"
            className="portal-profile-btn"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
          >
            <span className="portal-avatar">S</span>
            <span className="portal-profile-name">Shaharyar</span>
            <ChevronDown size={14} />
          </button>

          {profileOpen && (
            <div className="portal-dropdown portal-profile-dropdown" role="menu">
              <div className="portal-dropdown-user">
                <User size={15} />
                <div>
                  <div className="portal-dropdown-user-name">Shaharyar</div>
                  <div className="portal-dropdown-user-role">Portal Operator</div>
                </div>
              </div>
              <div className="portal-dropdown-divider" />
              <button
                type="button"
                className="portal-dropdown-item"
                onClick={() => {
                  onNavigate('dashboard');
                  setProfileOpen(false);
                }}
              >
                <LayoutDashboard size={15} />
                Dashboard
              </button>
              <button
                type="button"
                className="portal-dropdown-item"
                onClick={() => {
                  onNavigate('settings');
                  setProfileOpen(false);
                }}
              >
                <Settings size={15} />
                Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
