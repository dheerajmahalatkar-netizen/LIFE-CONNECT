import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { apiFetch } from '../services/api';
import { BloodDropLogo } from '../components/BloodDropLogo';
import { NotificationsDrawer } from '../components/NotificationsDrawer';
import donorAvatar from '../assets/donor_avatar.png';

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export const PortalLayout: React.FC<{
  portalTitle: string;
  navItems: NavItem[];
  mobileBottomNav?: boolean;
  children: React.ReactNode;
}> = ({ portalTitle, navItems, mobileBottomNav = false, children }) => {
  const { user, logout } = useAuth();
  const { t, toggleLang } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: notifData } = useQuery<{ unread_count: number }>({
    queryKey: ['notifications'],
    queryFn: () => apiFetch('/notifications'),
    refetchInterval: 20000,
    enabled: !!user,
  });

  const unread = notifData?.unread_count || 0;

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  if (mobileBottomNav) {
    return (
      <div className="min-h-screen bg-warm-background flex flex-col items-center">
        <div className="w-full max-w-[430px] md:max-w-3xl min-h-screen bg-warm-background flex flex-col pb-24">
          <header className="sticky top-0 z-20 bg-surface border-b border-outline px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={donorAvatar}
                alt={user?.full_name || 'Donor'}
                className="w-10 h-10 rounded-full object-cover border border-outline shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs text-on-surface-variant">{t('namaskara')}</p>
                <h1 className="text-[15px] font-semibold text-on-surface truncate">
                  {user?.full_name}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleLang}
                className="px-3 py-1.5 rounded-full bg-surface-container border border-outline text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors"
              >
                {t('switchLang')}
              </button>
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline hover:bg-surface-container"
              >
                <Bell className="w-4 h-4 text-on-surface" />
                {unread > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-primary text-on-primary text-[11px] font-semibold flex items-center justify-center tabular-nums">
                    {unread}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={t('logout')}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline hover:bg-critical-container hover:text-critical"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 pt-4 space-y-4">{children}</main>

          <nav
            aria-label="Donor navigation"
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] md:max-w-3xl z-30 bg-surface border-t border-outline px-2 py-1.5 flex items-center justify-around"
          >
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                    active ? 'text-primary bg-soft-blush' : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {item.icon}
                  <span className="truncate max-w-[64px]">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-warm-background">
      {/* Desktop Sidebar & Mobile Header */}
      <aside className="w-full lg:w-64 shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-outline flex flex-col justify-between p-4">
        <div className="space-y-4 lg:space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-soft-blush flex items-center justify-center border border-outline shrink-0">
                <BloodDropLogo size={26} />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-[15px] text-on-surface block leading-tight">
                  LIFE<span className="text-primary">Connect</span>
                </span>
                <span className="text-xs font-medium text-on-surface-variant truncate block">{portalTitle}</span>
              </div>
            </div>
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleLang}
                className="px-2.5 py-1.5 rounded-lg bg-surface-container border border-outline text-xs font-semibold text-on-surface"
              >
                {t('switchLang')}
              </button>
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-outline bg-surface"
              >
                <Bell className="w-4 h-4" />
                {unread > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-on-primary text-[10px] font-bold flex items-center justify-center">
                    {unread}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label={t('logout')}
                title={t('logout')}
                className="p-2 rounded-lg border border-outline bg-surface text-critical hover:bg-critical-container"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-lg border border-outline text-on-surface"
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <nav className={`${mobileMenuOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-1`}>
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-soft-blush text-on-soft-blush'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-critical text-on-critical text-xs flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden mt-2 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-critical/30 bg-critical-container/60 text-on-critical-container text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('logout')} / Switch Account</span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 pt-4 border-t border-outline">
          <div className="px-2 py-1">
            <p className="text-xs font-semibold text-on-surface truncate">{user?.full_name}</p>
            <p className="text-[11px] text-secondary-text truncate">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="flex-1 py-2 rounded-lg bg-surface-container border border-outline text-xs font-semibold text-on-surface hover:bg-surface-container-high"
            >
              {t('switchLang')}
            </button>
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg border border-outline bg-surface hover:bg-surface-container"
            >
              <Bell className="w-4 h-4" />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-on-primary text-[10px] font-bold flex items-center justify-center">
                  {unread}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t('logout')}
              className="p-2 rounded-lg border border-outline bg-surface hover:bg-critical-container hover:text-critical"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        {children}
      </main>

      <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
};
