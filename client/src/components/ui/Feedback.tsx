import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Info,
  LogIn,
  LogOut,
  ShieldCheck,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useAppStore } from '../../store/useAppStore';
import type { ComplaintStatus, RegistrationStatus, VisitorStatus } from '../../types/api';

type AnyStatus = VisitorStatus | ComplaintStatus | RegistrationStatus;

const STATUS_META: Record<
  AnyStatus,
  { label: string; className: string; icon: typeof Clock }
> = {
  pending: { label: 'Pending', className: 'status-pending', icon: Clock },
  approved: { label: 'Approved', className: 'status-approved', icon: CheckCircle2 },
  denied: { label: 'Denied', className: 'status-denied', icon: XCircle },
  rejected: { label: 'Rejected', className: 'status-denied', icon: XCircle },
  inside: { label: 'Inside', className: 'status-inside', icon: LogIn },
  exited: { label: 'Exited', className: 'status-exited', icon: LogOut },
  open: { label: 'Open', className: 'status-pending', icon: AlertTriangle },
  resolved: { label: 'Resolved', className: 'status-approved', icon: CheckCircle2 },
};

export function StatusBadge({ status }: { status: AnyStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;
  const Icon = meta.icon;
  const reduced = useReducedMotion();

  return (
    <motion.span
      key={status}
      initial={reduced ? false : { scale: 0.92, opacity: 0.8 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.18 }}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tracking-tight ${meta.className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </motion.span>
  );
}

export function LivePulseDot({ label = 'Live' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
      </span>
      <span>{label}</span>
    </span>
  );
}

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="glass-card animate-pulse p-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-2/5 rounded-md bg-slate-200/80 dark:bg-slate-700/70" />
              <div className="h-3 w-3/5 rounded-md bg-slate-200/60 dark:bg-slate-800/80" />
            </div>
            <div className="h-7 w-20 rounded-lg bg-slate-200/80 dark:bg-slate-700/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-card flex flex-col items-center justify-center px-6 py-10 text-center">
      <svg
        width="68"
        height="68"
        viewBox="0 0 68 68"
        fill="none"
        aria-hidden="true"
        className="mb-3 text-indigo-500/75 dark:text-cyan-400/75"
      >
        <rect
          x="10"
          y="14"
          width="48"
          height="42"
          rx="12"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
        <path
          d="M24 34h20M34 24v20"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const reduced = useReducedMotion();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-3 bottom-20 left-3 z-50 flex flex-col gap-2 sm:top-16 sm:right-4 sm:bottom-auto sm:left-auto sm:w-full sm:max-w-sm"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon =
            t.kind === 'success'
              ? CheckCircle2
              : t.kind === 'error'
              ? XCircle
              : Info;
          const accent =
            t.kind === 'success'
              ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
              : t.kind === 'error'
              ? 'border-rose-500/40 text-rose-700 dark:text-rose-300'
              : 'border-indigo-500/40 text-indigo-700 dark:text-cyan-300';
          return (
            <motion.div
              key={t.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white/96 p-3 shadow-lg backdrop-blur-md dark:bg-slate-900/96 ${accent}`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.title}
                </p>
                {t.message ? (
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {t.message}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ConfirmDialog() {
  const confirmDialog = useAppStore((s) => s.confirmDialog);
  const closeConfirm = useAppStore((s) => s.closeConfirm);
  const [busy, setBusy] = useState(false);
  const reduced = useReducedMotion();

  const handleConfirm = async () => {
    if (!confirmDialog || busy) return;
    setBusy(true);
    try {
      await confirmDialog.onConfirm();
      closeConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {confirmDialog ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="glass-card w-full max-w-md border border-slate-200/80 bg-white p-5 shadow-2xl dark:border-slate-700/80 dark:bg-slate-900"
          >
            <h2
              id="confirm-dialog-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {confirmDialog.title}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {confirmDialog.message}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={closeConfirm}
                className="min-h-[44px] rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-60 ${
                  confirmDialog.destructive
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'brand-gradient hover:opacity-95'
                }`}
              >
                {busy ? 'Processing…' : confirmDialog.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function OfflineIndicator() {
  const online = useOnlineStatus();
  const pendingOfflineCount = useAppStore((s) => s.pendingOfflineCount);

  if (online && pendingOfflineCount === 0) return null;

  return (
    <div
      role="status"
      className={`flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold ${
        online ? 'bg-indigo-600 text-white' : 'bg-amber-500 text-slate-950'
      }`}
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {!online
          ? pendingOfflineCount > 0
            ? `Offline mode — cached data active · ${pendingOfflineCount} queued action${pendingOfflineCount === 1 ? '' : 's'} pending sync.`
            : 'Offline mode — showing cached Smart Stay shell and data until gate network returns.'
          : `Reconnected — syncing ${pendingOfflineCount} queued gate action${pendingOfflineCount === 1 ? '' : 's'}…`}
      </span>
    </div>
  );
}

export function PWAInstallButton() {
  const { canPrompt, isInstalled, isIos, triggerInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled || (!canPrompt && !isIos)) return null;

  const handleClick = async () => {
    const result = await triggerInstall();
    if (result === 'ios') {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 active:scale-[0.97] dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-cyan-300 dark:hover:bg-indigo-500/25"
        aria-label="Install Smart Stay app"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Install App</span>
      </button>

      {showIosGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-sm sm:items-center"
        >
          <div className="glass-card w-full max-w-sm bg-white p-5 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
                <h3 className="font-display text-base font-bold">Install Smart Stay</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300">
              Tap the Safari <strong>Share</strong> icon and choose{' '}
              <strong>Add to Home Screen</strong> for instant offline gate access.
            </p>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-4 w-full min-h-[44px] rounded-xl brand-gradient text-sm font-semibold text-white"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
