import React, { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  MessageSquareText,
  CloudSun,
  Sprout,
  TrendingUp,
  BookOpen,
  Settings,
  Menu,
  X,
  Leaf,
  MapPin,
} from 'lucide-react';
import { getHealth } from '../api';
import { getFarmProfile } from '../utils/preferences';

const NAV_ITEMS = [
  { group: 'Intelligence', to: '/chat', label: 'AI Chatbot', icon: MessageSquareText, badge: 'AI' },
  { group: 'Intelligence', to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { group: 'Intelligence', to: '/weather', label: 'Weather', icon: CloudSun },
  { group: 'Markets & Planning', to: '/crops', label: 'Regional Crops', icon: Sprout },
  { group: 'Markets & Planning', to: '/predict', label: 'Price Forecast', icon: TrendingUp },
  { group: 'Support', to: '/schemes', label: 'Govt Schemes', icon: BookOpen },
  { group: 'Support', to: '/settings', label: 'Profile & Settings', icon: Settings },
];

const TITLE_MAP = {
  '/chat': 'AI Agriculture Assistant',
  '/dashboard': 'Farm Overview Dashboard',
  '/weather': 'Weather Intelligence',
  '/crops': 'Regional Crop Explorer',
  '/predict': 'Mandi Price Forecast',
  '/schemes': 'Government Schemes & Insurance',
  '/settings': 'Farm Profile & Settings',
};

const AppLayout = ({ children }) => {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profile, setProfile] = useState(getFarmProfile());
  const [health, setHealth] = useState({ status: 'checking', chatbot_configured: null });

  useEffect(() => {
    const syncProfile = () => setProfile(getFarmProfile());
    window.addEventListener('farm-profile-updated', syncProfile);
    window.addEventListener('storage', syncProfile);
    return () => {
      window.removeEventListener('farm-profile-updated', syncProfile);
      window.removeEventListener('storage', syncProfile);
    };
  }, []);

  useEffect(() => {
    getHealth()
      .then((res) => setHealth(res))
      .catch(() => setHealth({ status: 'offline', chatbot_configured: false }));
  }, [location.pathname]);

  const groups = ['Intelligence', 'Markets & Planning', 'Support'];
  const isChatPage = location.pathname === '/chat';

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-brand">
          <Link to="/" className="brand-mark" style={{ textDecoration: 'none' }}>
            <div className="brand-icon">
              <Leaf size={20} />
            </div>
            <div>
              <div className="brand-title">SmartAgri</div>
              <div className="brand-sub">AI Farming Platform</div>
            </div>
          </Link>
          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {groups.map((group) => (
            <div key={group}>
              <div className="sidebar-section-label">{group}</div>
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                    {item.badge && <span className="nav-badge">{item.badge}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <Link to="/settings" className="sidebar-farm-card" style={{ textDecoration: 'none' }}>
          <div className="farm-label">Active Farm</div>
          <div className="farm-name" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <MapPin size={14} color="var(--brand-700)" /> {profile.location}
          </div>
          <div className="farm-meta">Primary crop: <strong>{profile.crop}</strong></div>
        </Link>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <h1 className="topbar-title">{TITLE_MAP[location.pathname] || 'SmartAgri AI'}</h1>
          </div>

          <div className="topbar-right">
            <span className="status-pill hide-mobile" title="Backend API status">
              <span
                className={`status-dot ${
                  health.status === 'offline' ? 'offline' : health.status === 'checking' ? 'warn' : ''
                }`}
              />
              {health.status === 'ok'
                ? 'API Online'
                : health.status === 'checking'
                ? 'Connecting...'
                : 'API Offline'}
            </span>
            <span className="badge badge-green hide-mobile">
              <Sprout size={12} /> {profile.crop}
            </span>
            <span className="hide-mobile" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {new Date().toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>
        </header>

        <main className={`page-content ${isChatPage ? 'chat-page-container' : ''}`}>
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
