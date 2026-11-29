import { registerSW } from 'virtual:pwa-register';
import { clearOfflineQueue } from './offlineQueue';

const OFFLINE_TOAST_SESSION_KEY = 'smartstay_offline_ready_notified';

export function initServiceWorker(onOfflineReadyNotify?: () => void): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  registerSW({
    immediate: true,
    onOfflineReady() {
      try {
        if (!sessionStorage.getItem(OFFLINE_TOAST_SESSION_KEY)) {
          sessionStorage.setItem(OFFLINE_TOAST_SESSION_KEY, '1');
          onOfflineReadyNotify?.();
        }
      } catch {
        onOfflineReadyNotify?.();
      }
    },
    onRegisterError(error) {
      console.warn('Service worker registration skipped:', error);
    },
  });
}

export async function clearOfflineApiCaches(): Promise<void> {
  clearOfflineQueue();
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await Promise.all([
      window.caches.delete('smartstay-api-cache'),
      window.caches.delete('smartstay-session-cache'),
    ]);
  } catch {
    // ignore Cache Storage errors
  }
}
