export interface QueuedMutation {
  id: string;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: string;
  label: string;
  createdAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const OFFLINE_QUEUE_KEY = 'smartstay_offline_queue_v1';

const memoryFallback = new Map<string, string>();

export function getDefaultStorage(): StorageLike {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return {
    getItem: (key) => memoryFallback.get(key) ?? null,
    setItem: (key, value) => {
      memoryFallback.set(key, value);
    },
    removeItem: (key) => {
      memoryFallback.delete(key);
    },
  };
}

export function isQueueableMutation(path: string, method?: string): boolean {
  const normalizedMethod = (method ?? 'GET').toUpperCase();
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(normalizedMethod)) {
    return false;
  }
  if (path === '/api/guard/verify-code') {
    return false;
  }
  return (
    path.startsWith('/api/guard/') ||
    path.startsWith('/api/resident/') ||
    path.startsWith('/api/admin/')
  );
}

export function describeMutation(path: string, method: string): string {
  if (path.includes('/verify-code')) return 'Verify guest code';
  if (path.includes('/walkin')) return 'Walk-in visitor request';
  if (path.includes('/status')) return 'Update visitor entry/exit';
  if (path.includes('/preapprove')) return 'Pre-approve guest pass';
  if (path.includes('/visitors/')) return 'Visitor decision';
  if (path.includes('/messages')) return method === 'DELETE' ? 'Delete message' : 'Post message';
  if (path.includes('/vote')) return 'Submit poll vote';
  if (path.includes('/complaints')) return 'Maintenance complaint';
  if (path.includes('/notices')) return method === 'DELETE' ? 'Delete notice' : 'Publish notice';
  if (path.includes('/registrations')) return 'Registration review';
  return `${method.toUpperCase()} ${path}`;
}

export function readOfflineQueue(storage: StorageLike = getDefaultStorage()): QueuedMutation[] {
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedMutation[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: QueuedMutation[], storage: StorageLike = getDefaultStorage()): void {
  try {
    if (items.length === 0) {
      storage.removeItem(OFFLINE_QUEUE_KEY);
    } else {
      storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOfflineMutation(
  entry: Omit<QueuedMutation, 'id' | 'createdAt'>,
  storage: StorageLike = getDefaultStorage()
): QueuedMutation[] {
  const queue = readOfflineQueue(storage);
  const next: QueuedMutation[] = [
    ...queue,
    {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  writeOfflineQueue(next, storage);
  return next;
}

export function clearOfflineQueue(storage: StorageLike = getDefaultStorage()): void {
  writeOfflineQueue([], storage);
}

export interface FlushResult {
  synced: number;
  remaining: number;
  droppedErrors: string[];
}

export async function flushOfflineQueue(
  executor: (item: QueuedMutation) => Promise<{ ok: boolean; status: number; message?: string }>,
  storage: StorageLike = getDefaultStorage()
): Promise<FlushResult> {
  const queue = readOfflineQueue(storage);
  if (queue.length === 0) {
    return { synced: 0, remaining: 0, droppedErrors: [] };
  }

  let synced = 0;
  const remaining: QueuedMutation[] = [];
  const droppedErrors: string[] = [];

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    try {
      const res = await executor(item);
      if (res.ok) {
        synced += 1;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
        // Permanent client error (e.g. validation or already processed); drop and report
        droppedErrors.push(`${item.label}: ${res.message || `Rejected (${res.status})`}`);
      } else {
        // Server unavailable / 5xx; keep this and subsequent items in FIFO order
        remaining.push(...queue.slice(i));
        break;
      }
    } catch {
      // Network still unreachable; keep this and subsequent items
      remaining.push(...queue.slice(i));
      break;
    }
  }

  writeOfflineQueue(remaining, storage);
  return { synced, remaining: remaining.length, droppedErrors };
}
