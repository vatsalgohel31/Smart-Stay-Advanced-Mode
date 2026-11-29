import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  BarChart3,
  Check,
  Copy,
  KeyRound,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Layout, type NavItem } from '../components/Layout';
import {
  EmptyState,
  LivePulseDot,
  SkeletonList,
  StatusBadge,
} from '../components/ui/Feedback';
import { ApiError, residentApi } from '../lib/api';
import {
  createComplaintSchema,
  createMessageSchema,
  preapproveGuestSchema,
} from '../lib/schemas';
import { useAppStore } from '../store/useAppStore';
import type { ComplaintCategory, VisitorRecord } from '../types/api';

type ResidentTab = 'visitors' | 'community' | 'polls' | 'complaints';

const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'water',
  'electricity',
  'lift',
  'parking',
  'cleaning',
  'security',
  'other',
];

export function ResidentPortal() {
  const user = useAppStore((s) => s.user);
  const pushToast = useAppStore((s) => s.pushToast);
  const openConfirm = useAppStore((s) => s.openConfirm);
  const queryClient = useQueryClient();
  const reduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<ResidentTab>('visitors');

  // Pre-approve guest state
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [generatedPass, setGeneratedPass] = useState<VisitorRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Community message state
  const [messageBody, setMessageBody] = useState('');

  // Complaint state
  const [category, setCategory] = useState<ComplaintCategory>('water');
  const [compTitle, setCompTitle] = useState('');
  const [compDesc, setCompDesc] = useState('');

  const { data: visitorsData, isLoading: loadingVisitors } = useQuery({
    queryKey: ['resident', 'visitors'],
    queryFn: () => residentApi.listVisitors(),
  });

  const { data: communityData, isLoading: loadingCommunity } = useQuery({
    queryKey: ['resident', 'community'],
    queryFn: () => residentApi.getCommunity(),
  });

  const { data: pollsData, isLoading: loadingPolls } = useQuery({
    queryKey: ['resident', 'polls'],
    queryFn: () => residentApi.listPolls(),
  });

  const { data: complaintsData, isLoading: loadingComplaints } = useQuery({
    queryKey: ['resident', 'complaints'],
    queryFn: () => residentApi.listComplaints(),
  });

  const visitors = visitorsData?.visitors ?? [];
  const pendingVisitors = useMemo(
    () => visitors.filter((v) => v.status === 'pending'),
    [visitors]
  );

  const decideMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'denied' }) =>
      residentApi.decideVisitor(id, status),
    onSuccess: ({ visitor }) => {
      void queryClient.invalidateQueries({ queryKey: ['resident', 'visitors'] });
      pushToast({
        kind: visitor.status === 'approved' ? 'success' : 'info',
        title: visitor.status === 'approved' ? 'Visitor Approved' : 'Visitor Denied',
        message: `${visitor.guestName} updated at the gate.`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Update Failed',
        message: err instanceof ApiError ? err.message : 'Unable to update visitor.',
      });
    },
  });

  const preapproveMutation = useMutation({
    mutationFn: residentApi.preapproveGuest,
    onSuccess: ({ visitor }) => {
      setGeneratedPass(visitor);
      setGuestName('');
      setGuestPhone('');
      setPurpose('');
      void queryClient.invalidateQueries({ queryKey: ['resident', 'visitors'] });
      pushToast({
        kind: 'success',
        title: '6-Digit Pass Generated',
        message: `Share code ${visitor.preapprovalCode} with ${visitor.guestName}.`,
      });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Could Not Generate Pass',
        message: err instanceof ApiError ? err.message : 'Check guest details.',
      });
    },
  });

  const messageMutation = useMutation({
    mutationFn: (body: string) => residentApi.postMessage(body),
    onSuccess: () => {
      setMessageBody('');
      void queryClient.invalidateQueries({ queryKey: ['resident', 'community'] });
      pushToast({ kind: 'success', title: 'Message Posted', message: 'Visible to all society members.' });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) {
        setMessageBody('');
        return;
      }
      pushToast({
        kind: 'error',
        title: 'Message Failed',
        message: err instanceof ApiError ? err.message : 'Unable to post message.',
      });
    },
  });

  const deleteMessageMutation = useMutation({
    mutationFn: (id: string) => residentApi.deleteOwnMessage(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['resident', 'community'] });
      pushToast({ kind: 'info', title: 'Message Removed' });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Delete Failed',
        message: err instanceof ApiError ? err.message : 'You can only delete your own messages.',
      });
    },
  });

  const voteMutation = useMutation({
    mutationFn: ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      residentApi.votePoll(pollId, optionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['resident', 'polls'] });
      pushToast({ kind: 'success', title: 'Flat Vote Recorded' });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) return;
      pushToast({
        kind: 'error',
        title: 'Vote Blocked',
        message: err instanceof ApiError ? err.message : 'Unable to submit vote.',
      });
    },
  });

  const complaintMutation = useMutation({
    mutationFn: residentApi.createComplaint,
    onSuccess: () => {
      setCompTitle('');
      setCompDesc('');
      void queryClient.invalidateQueries({ queryKey: ['resident', 'complaints'] });
      pushToast({ kind: 'success', title: 'Complaint Logged', message: 'Society Admin has been notified.' });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.isOfflineQueued) {
        setCompTitle('');
        setCompDesc('');
        return;
      }
      pushToast({
        kind: 'error',
        title: 'Submission Failed',
        message: err instanceof ApiError ? err.message : 'Check complaint details.',
      });
    },
  });

  const handlePreapprove = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = preapproveGuestSchema.safeParse({ guestName, guestPhone, purpose });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Guest Pass',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    preapproveMutation.mutate(parsed.data);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handlePostMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createMessageSchema.safeParse({ body: messageBody });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Message',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    messageMutation.mutate(parsed.data.body);
  };

  const handleComplaintSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createComplaintSchema.safeParse({
      category,
      title: compTitle,
      description: compDesc,
    });
    if (!parsed.success) {
      pushToast({
        kind: 'error',
        title: 'Invalid Complaint',
        message: parsed.error.issues[0]?.message,
      });
      return;
    }
    complaintMutation.mutate(parsed.data);
  };

  const navItems: NavItem[] = [
    {
      id: 'visitors',
      label: 'Visitors & Passes',
      shortLabel: 'Visitors',
      icon: Users,
      badge: pendingVisitors.length,
    },
    { id: 'community', label: 'Notices & Chat', shortLabel: 'Notices', icon: Megaphone },
    { id: 'polls', label: 'Society Polls', shortLabel: 'Polls', icon: BarChart3 },
    { id: 'complaints', label: 'Complaints', shortLabel: 'Issues', icon: ShieldAlert },
  ];

  return (
    <Layout
      title={`Flat ${user?.flatNumber ?? ''} Portal`}
      subtitle="Approve visitors in real time, create 6-digit guest passes, vote in polls, and track flat requests."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as ResidentTab)}
    >
      {activeTab === 'visitors' ? (
        <div className="space-y-6">
          {/* Realtime Pending Queue */}
          {pendingVisitors.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Waiting at Gate ({pendingVisitors.length})
                </h2>
                <LivePulseDot label="Realtime Push" />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {pendingVisitors.map((v) => (
                  <motion.article
                    key={v.id}
                    data-visitor-id={v.id}
                    initial={reduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="glass-card border-amber-300/70 bg-amber-50/60 p-4 dark:border-amber-500/35 dark:bg-amber-500/10"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {v.guestName}
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          {v.purpose} • <span className="font-mono text-xs">{v.guestPhone}</span>
                        </p>
                      </div>
                      <StatusBadge status={v.status} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate({ id: v.id, status: 'approved' })}
                        className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                      >
                        <UserCheck className="h-4 w-4" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate({ id: v.id, status: 'denied' })}
                        className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 active:scale-[0.98] dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Deny</span>
                      </button>
                    </div>
                  </motion.article>
                ))}
              </div>
            </section>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Pre-Approve Guest Card */}
            <section className="glass-card p-5 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Pre-Approve Guest
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generates a one-time 6-digit gate pass valid for 24 hours.
                  </p>
                </div>
              </div>

              <form onSubmit={handlePreapprove} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="pre-name"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Guest Name
                  </label>
                  <input
                    id="pre-name"
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Meera Nair"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pre-phone"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Phone (Optional)
                  </label>
                  <input
                    id="pre-phone"
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="10-digit phone"
                    className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pre-purpose"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Purpose
                  </label>
                  <input
                    id="pre-purpose"
                    type="text"
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Family dinner"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={preapproveMutation.isPending}
                  className="brand-gradient flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {preapproveMutation.isPending ? 'Generating…' : 'Generate 6-Digit Pass'}
                  </span>
                </button>
              </form>

              {generatedPass?.preapprovalCode ? (
                <div className="brand-gradient-subtle mt-4 rounded-2xl border border-indigo-200/80 p-4 dark:border-indigo-500/35">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-cyan-300">
                    Active Pass for {generatedPass.guestName}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-3xl font-bold tracking-[0.22em] text-slate-900 dark:text-white">
                      {generatedPass.preapprovalCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(generatedPass.preapprovalCode!)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-slate-800 shadow-xs dark:bg-slate-800 dark:text-slate-100"
                    >
                      {copiedCode ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                      <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Flat Visitor History */}
            <section className="space-y-3 lg:col-span-7">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Flat Visitor History
              </h2>
              {loadingVisitors ? (
                <SkeletonList rows={3} />
              ) : visitors.length === 0 ? (
                <EmptyState
                  title="No visitors recorded yet"
                  description="Pre-approve a guest or approve gate requests for your flat here."
                />
              ) : (
                <div className="space-y-2.5">
                  {visitors.map((v) => (
                    <div
                      key={v.id}
                      className="glass-card flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display font-bold text-slate-900 dark:text-white">
                            {v.guestName}
                          </h3>
                          <StatusBadge status={v.status} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {v.purpose} •{' '}
                          {v.preapprovalCode ? (
                            <span className="font-mono font-semibold text-indigo-700 dark:text-cyan-300">
                              Code {v.preapprovalCode}
                            </span>
                          ) : (
                            'Walk-in'
                          )}
                        </p>
                      </div>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {new Date(v.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}

      {activeTab === 'community' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Society Notices */}
          <section className="space-y-3 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Official Notices
              </h2>
            </div>
            {loadingCommunity ? (
              <SkeletonList rows={2} />
            ) : (communityData?.notices.length ?? 0) === 0 ? (
              <EmptyState title="No notices posted" description="Admin announcements appear here." />
            ) : (
              <div className="space-y-3">
                {communityData!.notices.map((n) => (
                  <article key={n.id} className="glass-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-bold text-slate-900 dark:text-white">
                        {n.title}
                      </h3>
                      <span className="font-mono shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(n.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {n.body}
                    </p>
                    <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      Posted by {n.authorName}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Community Message Board */}
          <section className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Resident Message Board
              </h2>
            </div>

            <form onSubmit={handlePostMessage} className="glass-card flex gap-2 p-3">
              <input
                type="text"
                required
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Share a message with all residents…"
                aria-label="Community message"
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={messageMutation.isPending}
                className="brand-gradient inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition active:scale-[0.98]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Post</span>
              </button>
            </form>

            {loadingCommunity ? (
              <SkeletonList rows={3} />
            ) : (communityData?.messages.length ?? 0) === 0 ? (
              <EmptyState
                title="No community messages yet"
                description="Start a helpful conversation with neighbors."
              />
            ) : (
              <div className="space-y-2.5">
                {communityData!.messages.map((m) => {
                  const isOwn = m.senderId === user?.id;
                  return (
                    <div key={m.id} className="glass-card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                            {m.senderName}
                          </span>
                          <span className="font-mono rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                            {m.flatNumber}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isOwn ? (
                            <button
                              type="button"
                              aria-label="Delete your message"
                              onClick={() =>
                                openConfirm({
                                  title: 'Delete message?',
                                  message: 'This message will be removed from the resident board.',
                                  confirmLabel: 'Delete',
                                  destructive: true,
                                  onConfirm: () => deleteMessageMutation.mutateAsync(m.id).then(() => undefined),
                                })
                              }
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">{m.body}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {activeTab === 'polls' ? (
        <section className="space-y-4">
          {loadingPolls ? (
            <SkeletonList rows={2} />
          ) : (pollsData?.polls.length ?? 0) === 0 ? (
            <EmptyState
              title="No active polls"
              description="Society polls created by Admin appear here (1 vote per flat)."
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {pollsData!.polls.map((poll) => {
                const totalVotes = poll.votes.length;
                const flatVote = poll.votes.find((v) => v.flatId === user?.flatId);
                const canVote = !poll.isClosed && !flatVote;

                return (
                  <div key={poll.id} className="glass-card p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {poll.question}
                      </h3>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          poll.isClosed
                            ? 'status-exited'
                            : 'status-approved'
                        }`}
                      >
                        {poll.isClosed ? 'Closed' : 'Open'}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {[...poll.options]
                        .sort((a, b) => a.sortOrder - b.sortOrder)
                        .map((opt) => {
                          const count = poll.votes.filter((v) => v.optionId === opt.id).length;
                          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                          const selected = flatVote?.optionId === opt.id;

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={!canVote || voteMutation.isPending}
                              onClick={() =>
                                voteMutation.mutate({ pollId: poll.id, optionId: opt.id })
                              }
                              className={`relative w-full overflow-hidden rounded-xl border p-3 text-left transition ${
                                selected
                                  ? 'border-indigo-500 bg-indigo-50/70 dark:border-cyan-400 dark:bg-indigo-500/15'
                                  : 'border-slate-200 bg-white/80 hover:border-indigo-300 disabled:cursor-default dark:border-slate-700 dark:bg-slate-900/70'
                              }`}
                            >
                              <div
                                className="absolute inset-y-0 left-0 bg-indigo-500/12 transition-all duration-500 dark:bg-cyan-400/15"
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between gap-2 text-sm">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {opt.label}
                                </span>
                                <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                                  {pct}% ({count})
                                </span>
                              </div>
                            </button>
                          );
                        })}
                    </div>

                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      {totalVotes} total flat vote{totalVotes === 1 ? '' : 's'} •{' '}
                      {flatVote
                        ? `Flat ${user?.flatNumber} voted`
                        : poll.isClosed
                        ? 'Voting closed'
                        : 'Tap an option to vote (1 vote per flat)'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeTab === 'complaints' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="glass-card p-5 lg:col-span-5">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Raise Maintenance Complaint
              </h2>
            </div>

            <form onSubmit={handleComplaintSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="comp-category"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Category
                </label>
                <select
                  id="comp-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm capitalize dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <option key={c} value={c} className="capitalize">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="comp-title"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Subject
                </label>
                <input
                  id="comp-title"
                  type="text"
                  required
                  value={compTitle}
                  onChange={(e) => setCompTitle(e.target.value)}
                  placeholder="Short summary of the issue"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="comp-desc"
                  className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Details
                </label>
                <textarea
                  id="comp-desc"
                  required
                  rows={3}
                  value={compDesc}
                  onChange={(e) => setCompDesc(e.target.value)}
                  placeholder="Describe location and details…"
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={complaintMutation.isPending}
                className="brand-gradient flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white"
              >
                <span>{complaintMutation.isPending ? 'Submitting…' : 'Submit Complaint'}</span>
              </button>
            </form>
          </section>

          <section className="space-y-3 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Your Flat&apos;s Complaints
            </h2>
            {loadingComplaints ? (
              <SkeletonList rows={3} />
            ) : (complaintsData?.complaints.length ?? 0) === 0 ? (
              <EmptyState
                title="No complaints logged"
                description="Raise an issue anytime and track resolution status here."
              />
            ) : (
              <div className="space-y-2.5">
                {complaintsData!.complaints.map((c) => (
                  <div key={c.id} className="glass-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {c.category}
                        </span>
                        <h3 className="font-display font-bold text-slate-900 dark:text-white">
                          {c.title}
                        </h3>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                      {c.description}
                    </p>
                    <p className="font-mono mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Logged {new Date(c.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Layout>
  );
}
