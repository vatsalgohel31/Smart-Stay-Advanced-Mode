import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  LayoutDashboard,
  Lock,
  Megaphone,
  Plus,
  RotateCcw,
  Settings,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Layout, type NavItem } from '../components/Layout';
import { EmptyState, SkeletonList, StatusBadge } from '../components/ui/Feedback';
import { ApiError, adminApi, authApi } from '../lib/api';
import {
  adminSettingsSchema,
  createNoticeSchema,
  createPollSchema,
  flatSchema,
  residentManageSchema,
} from '../lib/schemas';
import { useAppStore } from '../store/useAppStore';
import type { ComplaintStatus, VisitorStatus } from '../types/api';

type AdminTab =
  | 'dashboard'
  | 'approvals'
  | 'directory'
  | 'community'
  | 'complaints'
  | 'settings';

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminPortal() {
  const user = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const openConfirm = useAppStore((s) => s.openConfirm);
  const resolvedTheme = useAppStore((s) => s.resolvedTheme);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  // Dashboard visitor log filters
  const [logDate, setLogDate] = useState('');
  const [logFlat, setLogFlat] = useState('');
  const [logStatus, setLogStatus] = useState<VisitorStatus | 'all'>('all');

  // Flat form
  const [editingFlatId, setEditingFlatId] = useState<string | null>(null);
  const [flatNum, setFlatNum] = useState('');
  const [flatWing, setFlatWing] = useState('');
  const [flatFloor, setFlatFloor] = useState('1');

  // Resident form
  const [editingResidentId, setEditingResidentId] = useState<string | null>(null);
  const [resName, setResName] = useState('');
  const [resFlat, setResFlat] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resApproved, setResApproved] = useState(true);

  // Notice form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');

  // Poll form
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  // Complaints filter
  const [compFilter, setCompFilter] = useState<'all' | ComplaintStatus>('all');

  // Admin settings
  const [adminEmail, setAdminEmail] = useState(user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const { data: dashboardData, isLoading: loadingDashboard } = useQuery({
    queryKey: ['admin', 'dashboard', logDate, logFlat, logStatus],
    queryFn: () =>
      adminApi.getDashboard({
        date: logDate || undefined,
        flat: logFlat || undefined,
        status: logStatus,
      }),
  });

  const { data: regData, isLoading: loadingReg } = useQuery({
    queryKey: ['admin', 'registrations'],
    queryFn: () => adminApi.listRegistrations(),
  });

  const { data: flatsData, isLoading: loadingFlats } = useQuery({
    queryKey: ['admin', 'flats'],
    queryFn: () => adminApi.listFlats(),
  });

  const { data: residentsData, isLoading: loadingResidents } = useQuery({
    queryKey: ['admin', 'residents'],
    queryFn: () => adminApi.listResidents(),
  });

  const { data: communityData, isLoading: loadingCommunity } = useQuery({
    queryKey: ['admin', 'community'],
    queryFn: () => adminApi.getCommunity(),
  });

  const { data: pollsData, isLoading: loadingPolls } = useQuery({
    queryKey: ['admin', 'polls'],
    queryFn: () => adminApi.listPolls(),
  });

  const { data: complaintsData, isLoading: loadingComplaints } = useQuery({
    queryKey: ['admin', 'complaints'],
    queryFn: () => adminApi.listComplaints(),
  });

  const pendingRegistrations = useMemo(
    () => (regData?.requests ?? []).filter((r) => r.status === 'pending').length,
    [regData]
  );

  // Mutations
  const decideRegMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      adminApi.decideRegistration(id, decision),
    onSuccess: ({ request }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'registrations'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'residents'] });
      pushToast({
        kind: request.status === 'approved' ? 'success' : 'info',
        title: `Registration ${request.status}`,
        message: `${request.fullName} (${request.flatNumber})`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Action Failed',
        message: err instanceof ApiError ? err.message : 'Unable to update registration.',
      });
    },
  });

  const saveFlatMutation = useMutation({
    mutationFn: (payload: { flatNumber: string; wing: string; floor: number }) =>
      editingFlatId
        ? adminApi.updateFlat(editingFlatId, payload)
        : adminApi.createFlat(payload),
    onSuccess: () => {
      setEditingFlatId(null);
      setFlatNum('');
      setFlatWing('');
      setFlatFloor('1');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'flats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'residents'] });
      pushToast({ kind: 'success', title: editingFlatId ? 'Flat Updated' : 'Flat Added' });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Flat Error',
        message: err instanceof ApiError ? err.message : 'Could not save flat.',
      });
    },
  });

  const deleteFlatMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteFlat(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'flats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'residents'] });
      pushToast({ kind: 'info', title: 'Flat Removed' });
    },
  });

  const saveResidentMutation = useMutation({
    mutationFn: (payload: {
      fullName: string;
      flatNumber: string;
      phone: string;
      isApproved: boolean;
    }) =>
      editingResidentId
        ? adminApi.updateResident(editingResidentId, payload)
        : adminApi.createResident(payload),
    onSuccess: () => {
      setEditingResidentId(null);
      setResName('');
      setResFlat('');
      setResPhone('');
      setResApproved(true);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'residents'] });
      pushToast({
        kind: 'success',
        title: editingResidentId ? 'Resident Updated' : 'Resident Added',
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Resident Error',
        message: err instanceof ApiError ? err.message : 'Could not save resident.',
      });
    },
  });

  const deleteResidentMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteResident(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'residents'] });
      pushToast({ kind: 'info', title: 'Resident Removed' });
    },
  });

  const createNoticeMutation = useMutation({
    mutationFn: adminApi.createNotice,
    onSuccess: () => {
      setNoticeTitle('');
      setNoticeBody('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'community'] });
      pushToast({ kind: 'success', title: 'Notice Published' });
    },
  });

  const deleteNoticeMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteNotice(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'community'] });
      pushToast({ kind: 'info', title: 'Notice Deleted' });
    },
  });

  const deleteMessageMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteAnyMessage(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'community'] });
      pushToast({ kind: 'info', title: 'Message Moderated' });
    },
  });

  const createPollMutation = useMutation({
    mutationFn: adminApi.createPoll,
    onSuccess: () => {
      setPollQuestion('');
      setPollOptions(['', '']);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'polls'] });
      pushToast({ kind: 'success', title: 'Poll Created' });
    },
  });

  const closePollMutation = useMutation({
    mutationFn: (id: string) => adminApi.closePoll(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'polls'] });
      pushToast({ kind: 'info', title: 'Poll Closed' });
    },
  });

  const updateComplaintMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ComplaintStatus }) =>
      adminApi.updateComplaintStatus(id, status),
    onSuccess: ({ complaint }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      pushToast({
        kind: complaint.status === 'resolved' ? 'success' : 'info',
        title: `Complaint ${complaint.status}`,
      });
    },
  });

  const settingsMutation = useMutation({
    mutationFn: authApi.updateAdminSettings,
    onSuccess: ({ user: updatedUser, message }) => {
      setUser(updatedUser);
      setCurrentPassword('');
      setNewPassword('');
      pushToast({ kind: 'success', title: 'Settings Saved', message });
    },
    onError: (err) =>
      pushToast({
        kind: 'error',
        title: 'Update Failed',
        message: err instanceof ApiError ? err.message : 'Unable to update settings.',
      }),
  });

  const handleSaveFlat = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = flatSchema.safeParse({
      flatNumber: flatNum,
      wing: flatWing,
      floor: flatFloor,
    });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Flat',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    saveFlatMutation.mutate(parsed.data);
  };

  const handleSaveResident = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = residentManageSchema.safeParse({
      fullName: resName,
      flatNumber: resFlat,
      phone: resPhone,
      isApproved: resApproved,
    });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Resident',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    saveResidentMutation.mutate(parsed.data);
  };

  const handleCreateNotice = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createNoticeSchema.safeParse({ title: noticeTitle, body: noticeBody });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Notice',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    createNoticeMutation.mutate(parsed.data);
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const parsed = createPollSchema.safeParse({
      question: pollQuestion,
      options: cleanOptions,
    });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Poll',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    createPollMutation.mutate(parsed.data);
  };

  const handleSettingsSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = adminSettingsSchema.safeParse({
      email: adminEmail,
      currentPassword,
      newPassword,
    });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Credentials',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    settingsMutation.mutate(parsed.data);
  };

  const stats = dashboardData?.stats;
  const visitorLog = dashboardData?.visitorLog ?? [];
  const filteredComplaints = useMemo(() => {
    const all = complaintsData?.complaints ?? [];
    if (compFilter === 'all') return all;
    return all.filter((c) => c.status === compFilter);
  }, [complaintsData, compFilter]);

  const axisColor = resolvedTheme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = resolvedTheme === 'dark' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
    {
      id: 'approvals',
      label: 'Approvals',
      shortLabel: 'Approve',
      icon: ClipboardCheck,
      badge: pendingRegistrations,
    },
    { id: 'directory', label: 'Flats & Residents', shortLabel: 'Directory', icon: Building2 },
    { id: 'community', label: 'Notices & Polls', shortLabel: 'Notices', icon: Megaphone },
    {
      id: 'complaints',
      label: 'Complaints',
      shortLabel: 'Issues',
      icon: ShieldAlert,
      badge: stats?.complaintsOpen,
    },
    { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
  ];

  return (
    <Layout
      title="Society Operations Console"
      subtitle="Live gate analytics, resident approvals, directory management, notices, polls, and settings."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as AdminTab)}
    >
      {activeTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {[
              {
                label: 'Visitors Today',
                value: stats?.visitorsToday ?? 0,
                accent: 'text-indigo-600 dark:text-indigo-400',
              },
              {
                label: 'Currently Inside',
                value: stats?.currentlyInside ?? 0,
                accent: 'text-cyan-600 dark:text-cyan-300',
              },
              {
                label: 'Pending Gate Approval',
                value: stats?.pendingApproval ?? 0,
                accent: 'text-amber-600 dark:text-amber-300',
              },
              {
                label: 'Open Complaints',
                value: stats?.complaintsOpen ?? 0,
                accent: 'text-rose-600 dark:text-rose-300',
              },
            ].map((kpi) => (
              <div key={kpi.label} className="glass-card p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </p>
                <p className={`font-mono mt-1.5 text-3xl font-bold tabular-nums ${kpi.accent}`}>
                  {loadingDashboard ? '—' : kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Recharts Analytics */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="glass-card p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Visitors per Day (Last 7 Days)
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.visitorsPerDay ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="label" stroke={axisColor} fontSize={12} tickLine={false} />
                    <YAxis
                      stroke={axisColor}
                      fontSize={12}
                      allowDecimals={false}
                      tickLine={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#ffffff',
                        borderColor: gridColor,
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Visitors" fill="#6366f1" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="glass-card p-5">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Complaints by Category
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.complaintsByCategory ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis dataKey="category" stroke={axisColor} fontSize={11} tickLine={false} />
                    <YAxis
                      stroke={axisColor}
                      fontSize={12}
                      allowDecimals={false}
                      tickLine={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: resolvedTheme === 'dark' ? '#0f172a' : '#ffffff',
                        borderColor: gridColor,
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Complaints" fill="#06b6d4" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Full Visitor Log with Date & Flat Filter */}
          <section className="glass-card p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Full Visitor Log
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Filter by date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="font-mono min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  aria-label="Filter by flat number"
                  value={logFlat}
                  onChange={(e) => setLogFlat(e.target.value)}
                  placeholder="Flat (e.g. A-101)"
                  className="font-mono min-h-[40px] w-36 rounded-xl border border-slate-200 bg-white px-3 text-xs uppercase placeholder:normal-case dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <select
                  aria-label="Filter by status"
                  value={logStatus}
                  onChange={(e) => setLogStatus(e.target.value as VisitorStatus | 'all')}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs capitalize dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {(['all', 'pending', 'approved', 'inside', 'denied', 'exited'] as const).map(
                    (s) => (
                      <option key={s} value={s} className="capitalize">
                        {s}
                      </option>
                    )
                  )}
                </select>
                {(logDate || logFlat || logStatus !== 'all') ? (
                  <button
                    type="button"
                    onClick={() => {
                      setLogDate('');
                      setLogFlat('');
                      setLogStatus('all');
                    }}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-cyan-300 dark:hover:bg-indigo-500/15"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              {visitorLog.length === 0 ? (
                <EmptyState
                  title="No matching visitor records"
                  description="Clear or adjust your date, flat, or status filters."
                />
              ) : (
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2.5 pr-3">Guest</th>
                      <th className="py-2.5 px-3">Flat</th>
                      <th className="py-2.5 px-3">Purpose / Type</th>
                      <th className="py-2.5 px-3">Check-In</th>
                      <th className="py-2.5 px-3">Check-Out</th>
                      <th className="py-2.5 pl-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                    {visitorLog.map((v) => (
                      <tr key={v.id}>
                        <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                          {v.guestName}
                        </td>
                        <td className="font-mono py-3 px-3 text-xs font-bold text-indigo-700 dark:text-cyan-300">
                          {v.flatNumber}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          {v.purpose}
                          {v.preapprovalCode ? (
                            <span className="font-mono ml-1.5 text-xs text-slate-400">
                              (#{v.preapprovalCode})
                            </span>
                          ) : null}
                        </td>
                        <td className="font-mono py-3 px-3 text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(v.enteredAt)}
                        </td>
                        <td className="font-mono py-3 px-3 text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(v.exitedAt)}
                        </td>
                        <td className="py-3 pl-3">
                          <StatusBadge status={v.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === 'approvals' ? (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Resident Registration Requests
          </h2>
          {loadingReg ? (
            <SkeletonList rows={3} />
          ) : (regData?.requests.length ?? 0) === 0 ? (
            <EmptyState
              title="No registration requests"
              description="New resident signup requests appear here for verification."
            />
          ) : (
            <div className="space-y-3">
              {regData!.requests.map((req) => (
                <div
                  key={req.id}
                  className="glass-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {req.fullName}
                      </h3>
                      <span className="font-mono rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                        {req.flatNumber}
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="font-mono mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Phone: {req.phone} • Requested {formatDateTime(req.createdAt)}
                    </p>
                  </div>

                  {req.status === 'pending' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={decideRegMutation.isPending}
                        onClick={() =>
                          decideRegMutation.mutate({ id: req.id, decision: 'approved' })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={decideRegMutation.isPending}
                        onClick={() =>
                          decideRegMutation.mutate({ id: req.id, decision: 'rejected' })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {activeTab === 'directory' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Flats CRUD */}
          <section className="space-y-4 lg:col-span-5">
            <div className="glass-card p-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingFlatId ? 'Edit Flat' : 'Add Flat'}
              </h2>
              <form onSubmit={handleSaveFlat} className="mt-3 space-y-3">
                <input
                  type="text"
                  required
                  value={flatNum}
                  onChange={(e) => setFlatNum(e.target.value)}
                  placeholder="Flat No. (e.g. C-302)"
                  className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={flatWing}
                    onChange={(e) => setFlatWing(e.target.value)}
                    placeholder="Wing (e.g. C)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={flatFloor}
                    onChange={(e) => setFlatFloor(e.target.value)}
                    placeholder="Floor"
                    className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saveFlatMutation.isPending}
                    className="brand-gradient inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{editingFlatId ? 'Save Flat' : 'Add Flat'}</span>
                  </button>
                  {editingFlatId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFlatId(null);
                        setFlatNum('');
                        setFlatWing('');
                        setFlatFloor('1');
                      }}
                      className="rounded-xl border border-slate-200 px-3 text-sm font-semibold dark:border-slate-700"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </div>

            <div className="space-y-2.5">
              {loadingFlats ? (
                <SkeletonList rows={3} />
              ) : (
                (flatsData?.flats ?? []).map((f) => (
                  <div
                    key={f.id}
                    className="glass-card flex items-center justify-between gap-3 p-3.5"
                  >
                    <div>
                      <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                        {f.flatNumber}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Wing {f.wing || '-'} • Floor {f.floor}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${f.flatNumber}`}
                        onClick={() => {
                          setEditingFlatId(f.id);
                          setFlatNum(f.flatNumber);
                          setFlatWing(f.wing);
                          setFlatFloor(String(f.floor));
                        }}
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${f.flatNumber}`}
                        onClick={() =>
                          openConfirm({
                            title: `Remove flat ${f.flatNumber}?`,
                            message: 'Residents assigned to this flat will be unassigned.',
                            confirmLabel: 'Remove',
                            destructive: true,
                            onConfirm: () =>
                              deleteFlatMutation.mutateAsync(f.id).then(() => undefined),
                          })
                        }
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Residents CRUD */}
          <section className="space-y-4 lg:col-span-7">
            <div className="glass-card p-5">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {editingResidentId ? 'Edit Resident' : 'Add Resident'}
                </h2>
              </div>
              <form onSubmit={handleSaveResident} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="Resident Full Name"
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  required
                  value={resFlat}
                  onChange={(e) => setResFlat(e.target.value)}
                  placeholder="Flat No. (e.g. A-101)"
                  className="font-mono min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="tel"
                  required
                  value={resPhone}
                  onChange={(e) => setResPhone(e.target.value)}
                  placeholder="10-digit Phone"
                  className="font-mono min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium dark:border-slate-700">
                  <input
                    type="checkbox"
                    checked={resApproved}
                    onChange={(e) => setResApproved(e.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  <span>Approved for Login</span>
                </label>

                <div className="flex gap-2 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={saveResidentMutation.isPending}
                    className="brand-gradient inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>{editingResidentId ? 'Save Resident' : 'Add Resident'}</span>
                  </button>
                  {editingResidentId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingResidentId(null);
                        setResName('');
                        setResFlat('');
                        setResPhone('');
                        setResApproved(true);
                      }}
                      className="rounded-xl border border-slate-200 px-3 text-sm font-semibold dark:border-slate-700"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </div>

            <div className="space-y-2.5">
              {loadingResidents ? (
                <SkeletonList rows={3} />
              ) : (
                (residentsData?.residents ?? []).map((r) => (
                  <div
                    key={r.id}
                    className="glass-card flex items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-slate-900 dark:text-white">
                          {r.fullName}
                        </h3>
                        <span className="font-mono rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                          {r.flatNumber ?? 'Unassigned'}
                        </span>
                        <StatusBadge status={r.isApproved ? 'approved' : 'pending'} />
                      </div>
                      <p className="font-mono mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {r.phone}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${r.fullName}`}
                        onClick={() => {
                          setEditingResidentId(r.id);
                          setResName(r.fullName);
                          setResFlat(r.flatNumber ?? '');
                          setResPhone(r.phone ?? '');
                          setResApproved(r.isApproved);
                        }}
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${r.fullName}`}
                        onClick={() =>
                          openConfirm({
                            title: `Remove resident ${r.fullName}?`,
                            message: 'This revokes OTP sign-in access for this resident.',
                            confirmLabel: 'Remove',
                            destructive: true,
                            onConfirm: () =>
                              deleteResidentMutation.mutateAsync(r.id).then(() => undefined),
                          })
                        }
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === 'community' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Notices + Message Moderation */}
          <div className="space-y-6 lg:col-span-6">
            <section className="glass-card p-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Publish Society Notice
              </h2>
              <form onSubmit={handleCreateNotice} className="mt-3 space-y-3">
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Notice headline"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <textarea
                  required
                  rows={3}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Announcement details for residents…"
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={createNoticeMutation.isPending}
                  className="brand-gradient min-h-[44px] w-full rounded-xl text-sm font-semibold text-white"
                >
                  {createNoticeMutation.isPending ? 'Publishing…' : 'Publish Notice'}
                </button>
              </form>
            </section>

            <section className="space-y-2.5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Active Notices
              </h3>
              {loadingCommunity ? (
                <SkeletonList rows={2} />
              ) : (
                (communityData?.notices ?? []).map((n) => (
                  <div key={n.id} className="glass-card flex items-start justify-between gap-3 p-4">
                    <div>
                      <h4 className="font-display font-bold text-slate-900 dark:text-white">
                        {n.title}
                      </h4>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.body}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete notice ${n.title}`}
                      onClick={() => deleteNoticeMutation.mutate(n.id)}
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2.5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Resident Messages (Admin Moderation)
              </h3>
              {(communityData?.messages ?? []).map((m) => (
                <div key={m.id} className="glass-card flex items-start justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs font-bold text-indigo-700 dark:text-cyan-300">
                      {m.senderName} ({m.flatNumber})
                    </p>
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{m.body}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete message"
                    onClick={() =>
                      openConfirm({
                        title: 'Delete resident message?',
                        message: 'Admin moderation permanently removes this message for all residents.',
                        confirmLabel: 'Delete',
                        destructive: true,
                        onConfirm: () =>
                          deleteMessageMutation.mutateAsync(m.id).then(() => undefined),
                      })
                    }
                    className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </section>
          </div>

          {/* Polls Management */}
          <div className="space-y-6 lg:col-span-6">
            <section className="glass-card p-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Create Society Poll
              </h2>
              <form onSubmit={handleCreatePoll} className="mt-3 space-y-3">
                <input
                  type="text"
                  required
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Poll question (e.g. Approve solar rooftop budget?)"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) =>
                          prev.map((item, i) => (i === idx ? e.target.value : item))
                        )
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    {pollOptions.length > 2 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-xl border border-slate-200 px-3 text-xs font-semibold text-rose-600 dark:border-slate-700"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                ))}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    + Add Option
                  </button>
                  <button
                    type="submit"
                    disabled={createPollMutation.isPending}
                    className="brand-gradient flex-1 min-h-[44px] rounded-xl text-sm font-semibold text-white"
                  >
                    Launch Poll
                  </button>
                </div>
              </form>
            </section>

            <section className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Polls &amp; Results
              </h3>
              {loadingPolls ? (
                <SkeletonList rows={2} />
              ) : (
                (pollsData?.polls ?? []).map((poll) => {
                  const total = poll.votes.length;
                  return (
                    <div key={poll.id} className="glass-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display font-bold text-slate-900 dark:text-white">
                          {poll.question}
                        </h4>
                        {!poll.isClosed ? (
                          <button
                            type="button"
                            onClick={() => closePollMutation.mutate(poll.id)}
                            className="shrink-0 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
                          >
                            Close Poll
                          </button>
                        ) : (
                          <span className="status-exited rounded-lg px-2 py-0.5 text-xs font-semibold">
                            Closed
                          </span>
                        )}
                      </div>

                      <div className="space-y-2">
                        {[...poll.options]
                          .sort((a, b) => a.sortOrder - b.sortOrder)
                          .map((o) => {
                            const count = poll.votes.filter((v) => v.optionId === o.id).length;
                            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                            return (
                              <div key={o.id} className="text-xs">
                                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-200">
                                  <span>{o.label}</span>
                                  <span className="font-mono">
                                    {pct}% ({count})
                                  </span>
                                </div>
                                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                  <div
                                    className="h-full rounded-full bg-indigo-600 dark:bg-cyan-400"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </div>
      ) : null}

      {activeTab === 'complaints' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              All Society Complaints
            </h2>
            <div className="flex gap-1.5">
              {(['all', 'open', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCompFilter(st)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold capitalize ${
                    compFilter === st
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {loadingComplaints ? (
            <SkeletonList rows={3} />
          ) : filteredComplaints.length === 0 ? (
            <EmptyState
              title="No complaints in this view"
              description="Society maintenance complaints appear here."
            />
          ) : (
            <div className="space-y-3">
              {filteredComplaints.map((c) => (
                <div
                  key={c.id}
                  className="glass-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                        {c.flatNumber}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {c.category}
                      </span>
                      <StatusBadge status={c.status} />
                    </div>
                    <h3 className="font-display font-bold text-slate-900 dark:text-white">
                      {c.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{c.description}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      By {c.residentName} • {formatDateTime(c.createdAt)}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {c.status === 'open' ? (
                      <button
                        type="button"
                        disabled={updateComplaintMutation.isPending}
                        onClick={() =>
                          updateComplaintMutation.mutate({ id: c.id, status: 'resolved' })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Mark Resolved</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updateComplaintMutation.isPending}
                        onClick={() =>
                          updateComplaintMutation.mutate({ id: c.id, status: 'open' })
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>Reopen</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {activeTab === 'settings' ? (
        <section className="glass-card max-w-lg p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Admin Account Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Change the administrator login email and password.
              </p>
            </div>
          </div>

          <form onSubmit={handleSettingsSave} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="settings-email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Admin Email
              </label>
              <input
                id="settings-email"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="settings-cur-pw"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Current Password
              </label>
              <input
                id="settings-cur-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="settings-new-pw"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                New Password (Optional)
              </label>
              <input
                id="settings-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Leave blank to keep current password"
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={settingsMutation.isPending}
              className="brand-gradient flex min-h-[48px] w-full items-center justify-center rounded-xl text-sm font-semibold text-white shadow-sm"
            >
              {settingsMutation.isPending ? 'Saving Credentials…' : 'Update Admin Credentials'}
            </button>
          </form>
        </section>
      ) : null}
    </Layout>
  );
}
