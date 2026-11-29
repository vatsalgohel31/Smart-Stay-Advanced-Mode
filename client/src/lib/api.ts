import type {
  AdminDashboardStats,
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatus,
  FlatRecord,
  MessageRecord,
  NoticeRecord,
  PollRecord,
  RegistrationRequestRecord,
  SafeUser,
  VisitorRecord,
  VisitorStatus,
} from '../types/api';

import { useAppStore } from '../store/useAppStore';
import {
  describeMutation,
  enqueueOfflineMutation,
  flushOfflineQueue,
  isQueueableMutation,
} from './offlineQueue';
import { clearOfflineApiCaches } from './pwa';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

export class ApiError extends Error {
  status: number;
  details?: { field: string; message: string }[];
  isOfflineQueued?: boolean;

  constructor(
    status: number,
    message: string,
    details?: { field: string; message: string }[],
    isOfflineQueued = false
  ) {
    super(message);
    this.status = status;
    this.details = details;
    this.isOfflineQueued = isOfflineQueued;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'Gatehouse',
      },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnUnauthorized = true
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'Gatehouse');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (options.method ?? 'GET').toUpperCase();

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (err) {
    if (isQueueableMutation(path, method)) {
      const next = enqueueOfflineMutation({
        path,
        method: method as 'POST' | 'PATCH' | 'PUT' | 'DELETE',
        body: typeof options.body === 'string' ? options.body : undefined,
        label: describeMutation(path, method),
      });
      useAppStore.getState().setPendingOfflineCount(next.length);
      useAppStore.getState().pushToast({
        kind: 'info',
        title: 'Queued Offline',
        message: 'Saved locally and will sync automatically when the gate network returns.',
      });
      throw new ApiError(
        0,
        'Saved offline — will sync automatically when reconnected.',
        undefined,
        true
      );
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new ApiError(0, 'Offline — reconnect to the gate network to complete this request.');
    }
    throw err;
  }

  if (
    response.status === 401 &&
    retryOnUnauthorized &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/resident/') &&
    path !== '/api/auth/refresh'
  ) {
    const refreshed = await attemptRefresh();
    if (refreshed) {
      return apiRequest<T>(path, options, false);
    }
  }

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      (data as { error?: string } | null)?.error || `Request failed (${response.status})`,
      (data as { details?: { field: string; message: string }[] } | null)?.details
    );
  }

  return data as T;
}

export const authApi = {
  getFlats: () => apiRequest<{ flats: FlatRecord[] }>('/api/auth/flats'),
  session: () => apiRequest<{ user: SafeUser | null }>('/api/auth/session', {}, false),
  me: () => apiRequest<{ user: SafeUser }>('/api/auth/me'),
  register: (payload: { fullName: string; flatNumber: string; phone: string }) =>
    apiRequest<{ request: RegistrationRequestRecord; message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendResidentOtp: (payload: { flatNumber: string; phone: string }) =>
    apiRequest<{ sent: boolean; provider: string; devHint?: string; message: string }>(
      '/api/auth/resident/send-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  verifyResidentOtp: (payload: { flatNumber: string; phone: string; otp: string }) =>
    apiRequest<{ user: SafeUser }>('/api/auth/resident/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loginAdmin: (payload: { email: string; password: string }) =>
    apiRequest<{ user: SafeUser }>('/api/auth/login/admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loginGuard: (payload: { guardId: string; pin: string }) =>
    apiRequest<{ user: SafeUser }>('/api/auth/login/guard', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: async () => {
    try {
      return await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, false);
    } finally {
      await clearOfflineApiCaches();
      useAppStore.getState().setPendingOfflineCount(0);
    }
  },
  updateAdminSettings: (payload: { email: string; currentPassword: string; newPassword?: string }) =>
    apiRequest<{ user: SafeUser; message: string }>('/api/auth/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export async function syncQueuedApiMutations() {
  const result = await flushOfflineQueue(async (item) => {
    const response = await fetch(`${API_BASE}${item.path}`, {
      method: item.method,
      credentials: 'include',
      headers: {
        'X-Requested-With': 'Gatehouse',
        ...(item.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: item.body,
    });
    const contentType = response.headers.get('content-type') ?? '';
    const data = contentType.includes('application/json')
      ? ((await response.json()) as { error?: string } | null)
      : null;
    return {
      ok: response.ok,
      status: response.status,
      message: data?.error,
    };
  });
  useAppStore.getState().setPendingOfflineCount(result.remaining);
  return result;
}

export const guardApi = {
  listVisitors: () =>
    apiRequest<{ visitors: VisitorRecord[]; flats: FlatRecord[] }>('/api/guard/visitors'),
  verifyCode: (code: string) =>
    apiRequest<{ visitor: VisitorRecord }>('/api/guard/verify-code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  createWalkin: (payload: {
    guestName: string;
    guestPhone: string;
    flatNumber: string;
    purpose: string;
  }) =>
    apiRequest<{ visitor: VisitorRecord }>('/api/guard/walkin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateVisitorStatus: (id: string, status: 'inside' | 'exited') =>
    apiRequest<{ visitor: VisitorRecord }>(`/api/guard/visitors/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export const residentApi = {
  listVisitors: () => apiRequest<{ visitors: VisitorRecord[] }>('/api/resident/visitors'),
  decideVisitor: (id: string, status: 'approved' | 'denied') =>
    apiRequest<{ visitor: VisitorRecord }>(`/api/resident/visitors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  preapproveGuest: (payload: { guestName: string; guestPhone?: string; purpose: string }) =>
    apiRequest<{ visitor: VisitorRecord }>('/api/resident/visitors/preapprove', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getCommunity: () =>
    apiRequest<{ notices: NoticeRecord[]; messages: MessageRecord[] }>('/api/resident/community'),
  postMessage: (body: string) =>
    apiRequest<{ message: MessageRecord }>('/api/resident/messages', {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  deleteOwnMessage: (id: string) =>
    apiRequest<{ deletedId: string }>(`/api/resident/messages/${id}`, {
      method: 'DELETE',
    }),
  listPolls: () => apiRequest<{ polls: PollRecord[] }>('/api/resident/polls'),
  votePoll: (pollId: string, optionId: string) =>
    apiRequest<{ poll: PollRecord }>(`/api/resident/polls/${pollId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    }),
  listComplaints: () => apiRequest<{ complaints: ComplaintRecord[] }>('/api/resident/complaints'),
  createComplaint: (payload: {
    category: ComplaintCategory;
    title: string;
    description: string;
  }) =>
    apiRequest<{ complaint: ComplaintRecord }>('/api/resident/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const adminApi = {
  getDashboard: (filters: { date?: string; flat?: string; status?: VisitorStatus | 'all' }) => {
    const params = new URLSearchParams();
    if (filters.date) params.set('date', filters.date);
    if (filters.flat) params.set('flat', filters.flat);
    if (filters.status && filters.status !== 'all') params.set('status', filters.status);
    const qs = params.toString();
    return apiRequest<{ stats: AdminDashboardStats; visitorLog: VisitorRecord[] }>(
      `/api/admin/dashboard${qs ? `?${qs}` : ''}`
    );
  },
  listRegistrations: () =>
    apiRequest<{ requests: RegistrationRequestRecord[] }>('/api/admin/registrations'),
  decideRegistration: (id: string, decision: 'approved' | 'rejected') =>
    apiRequest<{ request: RegistrationRequestRecord }>(`/api/admin/registrations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ decision }),
    }),
  listFlats: () => apiRequest<{ flats: FlatRecord[] }>('/api/admin/flats'),
  createFlat: (payload: { flatNumber: string; wing: string; floor: number }) =>
    apiRequest<{ flat: FlatRecord }>('/api/admin/flats', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFlat: (id: string, payload: { flatNumber: string; wing: string; floor: number }) =>
    apiRequest<{ flat: FlatRecord }>(`/api/admin/flats/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteFlat: (id: string) =>
    apiRequest<{ deletedId: string }>(`/api/admin/flats/${id}`, { method: 'DELETE' }),
  listResidents: () => apiRequest<{ residents: SafeUser[] }>('/api/admin/residents'),
  createResident: (payload: {
    fullName: string;
    flatNumber: string;
    phone: string;
    isApproved?: boolean;
  }) =>
    apiRequest<{ resident: SafeUser }>('/api/admin/residents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateResident: (
    id: string,
    payload: { fullName: string; flatNumber: string; phone: string; isApproved?: boolean }
  ) =>
    apiRequest<{ resident: SafeUser }>(`/api/admin/residents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteResident: (id: string) =>
    apiRequest<{ deletedId: string }>(`/api/admin/residents/${id}`, { method: 'DELETE' }),
  getCommunity: () =>
    apiRequest<{ notices: NoticeRecord[]; messages: MessageRecord[] }>('/api/admin/community'),
  createNotice: (payload: { title: string; body: string }) =>
    apiRequest<{ notice: NoticeRecord }>('/api/admin/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteNotice: (id: string) =>
    apiRequest<{ deletedId: string }>(`/api/admin/notices/${id}`, { method: 'DELETE' }),
  deleteAnyMessage: (id: string) =>
    apiRequest<{ deletedId: string }>(`/api/admin/messages/${id}`, { method: 'DELETE' }),
  listPolls: () => apiRequest<{ polls: PollRecord[] }>('/api/admin/polls'),
  createPoll: (payload: { question: string; options: string[] }) =>
    apiRequest<{ poll: PollRecord }>('/api/admin/polls', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  closePoll: (id: string) =>
    apiRequest<{ poll: PollRecord }>(`/api/admin/polls/${id}/close`, { method: 'PATCH' }),
  listComplaints: () => apiRequest<{ complaints: ComplaintRecord[] }>('/api/admin/complaints'),
  updateComplaintStatus: (id: string, status: ComplaintStatus) =>
    apiRequest<{ complaint: ComplaintRecord }>(`/api/admin/complaints/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
