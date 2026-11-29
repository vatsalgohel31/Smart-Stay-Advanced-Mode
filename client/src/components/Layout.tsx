import { type ReactNode, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { authApi } from '../lib/api';
import {
  getNotificationPermission,
  isNotificationSupported,
  requestNotificationPermission,
} from '../lib/notifications';
import { useAppStore } from '../store/useAppStore';
import { OfflineIndicator, PWAInstallButton } from './ui/Feedback';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: typeof ShieldCheck;
  badge?: number;
}

interface LayoutProps {
  title: string;
  subtitle?: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  children: ReactNode;
}

export function Layout({
  title,
  subtitle,
  navItems,
  activeTab,
  onTabChange,
  children,
}: LayoutProps) {
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const theme = useAppStore((s) => s.theme);
  const cycleTheme = useAppStore((s) => s.cycleTheme);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const pushToast = useAppStore((s) => s.pushToast);
  const clearToasts = useAppStore((s) => s.clearToasts);
  const reduced = useReducedMotion();

  const [notifPermission, setNotifPermission] = useState(getNotificationPermission);
  const [loggingOut, setLoggingOut] = useState(false);

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel =
    theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto';

  const handleNotificationToggle = async () => {
    const res = await requestNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      pushToast({
        kind: 'success',
        title: 'Push Alerts Enabled',
        message: 'Browser alerts are active for visitor requests.',
      });
    } else if (res === 'denied') {
      pushToast({
        kind: 'error',
        title: 'Notifications Blocked',
        message: 'Enable notifications in browser site settings to receive gate alerts.',
      });
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await authApi.logout();
    } finally {
      clearToasts();
      setUser(null);
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineIndicator />

      {/* Sticky Glass Top Bar (56px mobile height <= 7% of 844px) */}
      <header className="glass-header sticky top-0 z-30 h-14 border-b px-3 sm:px-5">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
                  Smart Stay
                </span>
                {user?.flatNumber ? (
                  <span className="font-mono rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                    {user.flatNumber}
                  </span>
                ) : user?.guardId ? (
                  <span className="font-mono rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                    {user.guardId}
                  </span>
                ) : null}
              </div>
              <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
                {user?.fullName} • {user?.role.toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <PWAInstallButton />

            {isNotificationSupported() ? (
              <button
                type="button"
                onClick={() => void handleNotificationToggle()}
                aria-label="Enable browser notifications"
                title={
                  notifPermission === 'granted'
                    ? 'Gate alerts enabled'
                    : 'Enable browser alerts'
                }
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-[0.96] sm:w-auto sm:px-2.5 ${
                  notifPermission === 'granted'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {notifPermission === 'granted' ? (
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bell className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            ) : null}

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Switch theme (current: ${themeLabel})`}
              title={`Theme: ${themeLabel}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.96] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              aria-label="Sign out"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-2.5 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.96] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-3 py-5 pb-24 sm:px-5 lg:pb-8">
        {/* Collapsible Desktop Sidebar */}
        <aside
          aria-label="Portal Navigation"
          className={`hidden shrink-0 lg:block transition-all duration-200 ${
            sidebarCollapsed ? 'w-[76px]' : 'w-60'
          }`}
        >
          <div className="glass-card sticky top-20 flex flex-col gap-1.5 p-2.5">
            <div className="flex items-center justify-between px-2 py-1.5">
              {!sidebarCollapsed ? (
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Navigation
                </span>
              ) : null}
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition active:scale-[0.98] ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed ? (
                    <span className="flex-1 truncate">{item.label}</span>
                  ) : null}
                  {!sidebarCollapsed && item.badge && item.badge > 0 ? (
                    <span
                      className={`font-mono rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main View */}
        <main className="min-w-0 flex-1">
          <div className="mb-5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {subtitle}
              </p>
            ) : null}
          </div>

          <motion.div
            key={activeTab}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (64px height; total sticky = 120px <= 15% of 844px) */}
      <nav
        aria-label="Mobile Navigation"
        className="glass-header fixed inset-x-0 bottom-0 z-30 h-16 border-t px-1.5 lg:hidden"
      >
        <div className="mx-auto flex h-full max-w-xl items-center justify-around gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative flex min-h-[46px] min-w-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[11px] font-semibold transition active:scale-[0.96] ${
                  active
                    ? 'text-indigo-700 dark:text-cyan-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.badge && item.badge > 0 ? (
                    <span className="font-mono absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="truncate max-w-full">
                  {item.shortLabel ?? item.label}
                </span>
                {active ? (
                  <span className="absolute bottom-0.5 h-0.5 w-6 rounded-full bg-indigo-600 dark:bg-cyan-400" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
