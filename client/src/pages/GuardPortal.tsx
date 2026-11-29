import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
  ClipboardList,
  DoorOpen,
  KeyRound,
  LogIn,
  LogOut,
  Search,
  Send,
  UserCheck,
} from 'lucide-react';
import { Layout, type NavItem } from '../components/Layout';
import {
  EmptyState,
  LivePulseDot,
  SkeletonList,
  StatusBadge,
} from '../components/ui/Feedback';
import { OtpCodeInput } from '../components/ui/OtpCodeInput';
import { ApiError, guardApi } from '../lib/api';
import { verifyCodeSchema, walkinRequestSchema } from '../lib/schemas';
import { useAppStore } from '../store/useAppStore';
import type { VisitorRecord, VisitorStatus } from '../types/api';

const STATUS_FILTERS: (VisitorStatus | 'all')[] = [
  'all',
  'pending',
  'approved',
  'inside',
  'denied',
  'exited',
];

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function GuardPortal() {
  const queryClient = useQueryClient();
  const pushToast = useAppStore((s) => s.pushToast);
  const reduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<'gate' | 'visitors'>('gate');
  const [passCode, setPassCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [verifiedGuest, setVerifiedGuest] = useState<VisitorRecord | null>(null);

  // Walk-in form
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [flatNumber, setFlatNumber] = useState('');
  const [purpose, setPurpose] = useState('');
  const [walkinError, setWalkinError] = useState('');

  // Visitor filters
  const [statusFilter, setStatusFilter] = useState<VisitorStatus | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['guard', 'visitors'],
    queryFn: () => guardApi.listVisitors(),
  });

  const visitors = data?.visitors ?? [];
  const flats = data?.flats ?? [];

  const pendingCount = useMemo(
    () => visitors.filter((v) => v.status === 'pending').length,
    [visitors]
  );

  const verifyMutation = useMutation({
    mutationFn: (code: string) => guardApi.verifyCode(code),
    onSuccess: ({ visitor }) => {
      setVerifiedGuest(visitor);
      setPassCode('');
      setCodeError('');
      void queryClient.invalidateQueries({ queryKey: ['guard', 'visitors'] });
      pushToast({
        kind: 'success',
        title: 'Entry Verified',
        message: `${visitor.guestName} marked inside for Flat ${visitor.flatNumber}.`,
      });
    },
    onError: (err) => {
      setVerifiedGuest(null);
      setCodeError(err instanceof ApiError ? err.message : 'Code verification failed.');
    },
  });

  const walkinMutation = useMutation({
    mutationFn: guardApi.createWalkin,
    onSuccess: ({ visitor }) => {
      setGuestName('');
      setGuestPhone('');
      setFlatNumber('');
      setPurpose('');
      setWalkinError('');
      void queryClient.invalidateQueries({ queryKey: ['guard', 'visitors'] });
      pushToast({
        kind: 'info',
        title: 'Approval Request Sent',
        message: `Notified Flat ${visitor.flatNumber} for ${visitor.guestName}.`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) {
        setGuestName('');
        setGuestPhone('');
        setFlatNumber('');
        setPurpose('');
        setWalkinError('');
        return;
      }
      setWalkinError(err instanceof ApiError ? err.message : 'Failed to send request.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'inside' | 'exited' }) =>
      guardApi.updateVisitorStatus(id, status),
    onSuccess: ({ visitor }) => {
      void queryClient.invalidateQueries({ queryKey: ['guard', 'visitors'] });
      pushToast({
        kind: 'success',
        title: visitor.status === 'inside' ? 'Visitor Entered' : 'Visitor Exited',
        message: `${visitor.guestName} (${visitor.flatNumber}) updated.`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Action Blocked',
        message: err instanceof ApiError ? err.message : 'Unable to update status.',
      });
    },
  });

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');
    const parsed = verifyCodeSchema.safeParse({ code: passCode });
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0]?.message ?? 'Enter a valid 6-digit pass code.');
      return;
    }
    verifyMutation.mutate(parsed.data.code);
  };

  const handleWalkinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWalkinError('');
    const parsed = walkinRequestSchema.safeParse({
      guestName,
      guestPhone,
      flatNumber,
      purpose,
    });
    if (!parsed.success) {
      setWalkinError(parsed.error.issues[0]?.message ?? 'Check all walk-in guest fields.');
      return;
    }
    walkinMutation.mutate(parsed.data);
  };

  const filteredVisitors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return visitors.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.guestName.toLowerCase().includes(q) ||
        v.flatNumber.toLowerCase().includes(q) ||
        v.purpose.toLowerCase().includes(q) ||
        (v.preapprovalCode ?? '').includes(q)
      );
    });
  }, [visitors, statusFilter, searchTerm]);

  const navItems: NavItem[] = [
    { id: 'gate', label: 'Gate Check-In', shortLabel: 'Check-In', icon: KeyRound },
    {
      id: 'visitors',
      label: 'Visitor Log',
      shortLabel: 'Visitors',
      icon: ClipboardList,
      badge: pendingCount,
    },
  ];

  return (
    <Layout
      title={activeTab === 'gate' ? 'Main Gate Check-In' : 'Gate Visitor Log'}
      subtitle="Verify 6-digit guest passes, notify flats for walk-ins, and log entry/exit."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as 'gate' | 'visitors')}
    >
      {activeTab === 'gate' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* 6-Digit Pre-Approval Code Verification */}
          <section className="glass-card p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    6-Digit Pass Verification
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Single-use guest code • Valid 24h from creation
                  </p>
                </div>
              </div>
              <LivePulseDot label="Gate Ready" />
            </div>

            <form onSubmit={handleVerifySubmit} className="mt-5 space-y-4">
              <OtpCodeInput
                label="Enter Guest Pass Code"
                value={passCode}
                onChange={(val) => {
                  setPassCode(val);
                  setCodeError('');
                }}
                idPrefix="guard-code"
              />

              {codeError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  {codeError}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={verifyMutation.isPending}
                className="brand-gradient flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
              >
                <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
                <span>
                  {verifyMutation.isPending ? 'Verifying Pass…' : 'Verify Code & Mark Inside'}
                </span>
              </button>
            </form>

            <AnimatePresence>
              {verifiedGuest ? (
                <motion.div
                  initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                  className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 dark:border-emerald-500/35 dark:bg-emerald-500/15"
                >
                  <div className="flex items-start gap-3">
                    <motion.div
                      initial={reduced ? false : { scale: 0.5, rotate: -15 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"
                    >
                      <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                    </motion.div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Pass Verified • Guest Marked Inside
                      </p>
                      <h3 className="font-display mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                        {verifiedGuest.guestName}
                      </h3>
                      <p className="text-sm text-slate-700 dark:text-slate-200">
                        Flat{' '}
                        <span className="font-mono font-bold">
                          {verifiedGuest.flatNumber}
                        </span>{' '}
                        • {verifiedGuest.purpose}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </section>

          {/* Walk-In Guest Request */}
          <section className="glass-card p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300">
                <DoorOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Walk-In Entry Request
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No pass? Request instant resident approval before entry.
                </p>
              </div>
            </div>

            {walkinError ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
              >
                {walkinError}
              </div>
            ) : null}

            <form onSubmit={handleWalkinSubmit} className="mt-5 space-y-3.5">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="walkin-name"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Guest Name
                  </label>
                  <input
                    id="walkin-name"
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Amazon Delivery"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="walkin-phone"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Guest Phone
                  </label>
                  <input
                    id="walkin-phone"
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit phone"
                    className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="walkin-flat"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Visiting Flat
                  </label>
                  {flats.length > 0 ? (
                    <select
                      id="walkin-flat"
                      required
                      value={flatNumber}
                      onChange={(e) => setFlatNumber(e.target.value)}
                      className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="">Select flat</option>
                      {flats.map((f) => (
                        <option key={f.id} value={f.flatNumber}>
                          {f.flatNumber}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="walkin-flat"
                      type="text"
                      required
                      value={flatNumber}
                      onChange={(e) => setFlatNumber(e.target.value)}
                      placeholder="e.g. A-101"
                      className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="walkin-purpose"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Purpose
                  </label>
                  <input
                    id="walkin-purpose"
                    type="text"
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Package delivery"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={walkinMutation.isPending}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-60 dark:border-indigo-500/30 dark:bg-indigo-500"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {walkinMutation.isPending
                    ? 'Sending Request…'
                    : 'Send request to resident'}
                </span>
              </button>
            </form>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="glass-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold capitalize transition ${
                      active
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search guest or flat…"
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {isLoading ? (
            <SkeletonList rows={4} />
          ) : filteredVisitors.length === 0 ? (
            <EmptyState
              title="No matching gate entries"
              description="Adjust your status filter or verify a new visitor pass at the gate."
            />
          ) : (
            <div className="space-y-3">
              {filteredVisitors.map((v, idx) => (
                <motion.article
                  key={v.id}
                  data-visitor-id={v.id}
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.2) }}
                  className="glass-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {v.guestName}
                      </h3>
                      <span className="font-mono rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {v.flatNumber}
                      </span>
                      <StatusBadge status={v.status} />
                      {v.status === 'pending' ? <LivePulseDot label="Awaiting Flat" /> : null}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {v.purpose} •{' '}
                      <span className="font-mono text-xs">{v.guestPhone || 'No phone'}</span>
                      {v.preapprovalCode ? (
                        <span className="font-mono ml-2 text-xs text-indigo-600 dark:text-cyan-300">
                          Code: {v.preapprovalCode}
                        </span>
                      ) : null}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      In: {formatTime(v.enteredAt)} • Out: {formatTime(v.exitedAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {v.status === 'approved' ? (
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ id: v.id, status: 'inside' })}
                        className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 active:scale-[0.98] sm:flex-initial"
                      >
                        <LogIn className="h-4 w-4" aria-hidden="true" />
                        <span>Mark Entry</span>
                      </button>
                    ) : null}

                    {v.status === 'inside' ? (
                      <button
                        type="button"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ id: v.id, status: 'exited' })}
                        className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] dark:border-slate-600 dark:bg-slate-700 dark:hover:bg-slate-600 sm:flex-initial"
                      >
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                        <span>Mark Exit</span>
                      </button>
                    ) : null}

                    {v.status === 'pending' ? (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                        Resident approval required
                      </span>
                    ) : null}
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
