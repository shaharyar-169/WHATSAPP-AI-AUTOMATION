import {
  LayoutDashboard,
  Sparkles,
  MessageCircle,
  Settings,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ai-assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'whatsapp-sender', label: 'WhatsApp Sender', icon: MessageCircle },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({
  activePage,
  onSelectPage,
  collapsed,
  mobileOpen,
  onCloseMobile,
}) {
  const handleNavClick = (id) => {
    onSelectPage(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="portal-sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`portal-sidebar ${collapsed ? 'collapsed' : ''} ${
          mobileOpen ? 'mobile-open' : ''
        }`}
        aria-label="Primary navigation"
      >
        <div className="portal-sidebar-brand">
          <div className="brand-icon">
            <MessageCircle size={20} />
          </div>
          {!collapsed && (
            <div className="portal-brand-text">
              <span className="portal-brand-name">WA Business</span>
              <span className="portal-brand-sub">Messaging Portal</span>
            </div>
          )}
          <button
            type="button"
            className="portal-mobile-close"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="portal-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`portal-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} className="portal-nav-icon" />
                {!collapsed && <span className="portal-nav-label">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="portal-sidebar-footer">
            <div className="portal-env-badge">
              <span className="status-dot" style={{ color: 'var(--wa-green)' }} />
              <span>Single-User Workspace</span>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
