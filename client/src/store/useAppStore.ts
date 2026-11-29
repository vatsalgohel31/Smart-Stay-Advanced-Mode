import { create } from 'zustand';
import { readOfflineQueue } from '../lib/offlineQueue';
import type { SafeUser } from '../types/api';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ToastKind = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  kind: ToastKind;
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

const THEME_STORAGE_KEY = 'gatehouse_theme';

function readStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

export function applyThemeToDocument(pref: ThemePreference): 'light' | 'dark' {
  const systemDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
  return resolved;
}

interface AppStoreState {
  user: SafeUser | null;
  authReady: boolean;
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  sidebarCollapsed: boolean;
  toasts: ToastItem[];
  confirmDialog: ConfirmDialogState | null;
  pendingOfflineCount: number;
  setUser: (user: SafeUser | null) => void;
  setAuthReady: (ready: boolean) => void;
  setTheme: (theme: ThemePreference) => void;
  cycleTheme: () => void;
  syncSystemTheme: () => void;
  toggleSidebar: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
  openConfirm: (dialog: ConfirmDialogState) => void;
  closeConfirm: () => void;
  setPendingOfflineCount: (count: number) => void;
}

const initialTheme = readStoredTheme();

export const useAppStore = create<AppStoreState>((set, get) => ({
  user: null,
  authReady: false,
  theme: initialTheme,
  resolvedTheme: applyThemeToDocument(initialTheme),
  sidebarCollapsed: false,
  toasts: [],
  confirmDialog: null,
  pendingOfflineCount: readOfflineQueue().length,

  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),

  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
    const resolvedTheme = applyThemeToDocument(theme);
    set({ theme, resolvedTheme });
  },

  cycleTheme: () => {
    const order: ThemePreference[] = ['system', 'light', 'dark'];
    const current = get().theme;
    const next = order[(order.indexOf(current) + 1) % order.length];
    get().setTheme(next);
  },

  syncSystemTheme: () => {
    const { theme } = get();
    if (theme === 'system') {
      set({ resolvedTheme: applyThemeToDocument('system') });
    }
  },

  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-1), { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 2800);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  clearToasts: () => set({ toasts: [] }),

  openConfirm: (confirmDialog) => set({ confirmDialog }),
  closeConfirm: () => set({ confirmDialog: null }),
  setPendingOfflineCount: (pendingOfflineCount) => set({ pendingOfflineCount }),
}));
