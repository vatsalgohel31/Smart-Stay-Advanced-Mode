import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  KeyRound,
  Monitor,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { OfflineIndicator, PWAInstallButton } from '../components/ui/Feedback';
import { OtpCodeInput } from '../components/ui/OtpCodeInput';
import { ApiError, authApi } from '../lib/api';
import {
  adminLoginSchema,
  guardLoginSchema,
  residentSendOtpSchema,
  residentVerifyOtpSchema,
} from '../lib/schemas';
import { useAppStore } from '../store/useAppStore';
import { useFirebase } from '../context/FirebaseContext';
import type { UserRole } from '../types/api';

export function LoginPage() {
  const navigate = useNavigate();
  const setUser = useAppStore((s) => s.setUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const theme = useAppStore((s) => s.theme);
  const cycleTheme = useAppStore((s) => s.cycleTheme);
  const reduced = useReducedMotion();

  const [role, setRole] = useState<UserRole>('resident');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { signInWithGoogle } = useFirebase();

  // Resident state
  const [flatNumber, setFlatNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [devHint, setDevHint] = useState<string | undefined>();

  // Guard state
  const [guardId, setGuardId] = useState('');
  const [pin, setPin] = useState('');

  // Admin state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const switchRole = (next: UserRole) => {
    setRole(next);
    setError('');
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = residentSendOtpSchema.safeParse({ flatNumber, phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check flat number and phone.');
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.sendResidentOtp(parsed.data);
      setOtpSent(true);
      setDevHint(res.devHint);
      pushToast({
        kind: 'info',
        title: 'OTP Sent',
        message: res.message,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = residentVerifyOtpSchema.safeParse({ flatNumber, phone, otp });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter the 6-digit OTP code.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await authApi.verifyResidentOtp(parsed.data);
      setUser(user);
      navigate('/resident', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = guardLoginSchema.safeParse({ guardId, pin });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter valid Guard ID and PIN.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await authApi.loginGuard(parsed.data);
      setUser(user);
      navigate('/guard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Guard sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = adminLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter valid Admin email and password.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await authApi.loginAdmin(parsed.data);
      setUser(user);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Admin sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      pushToast({
        kind: 'success',
        title: 'Signed in with Google',
        message: 'Welcome to your Smart Stay Cloud Workspace.',
      });
      navigate('/workspace', { replace: true });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by the browser. Please allow popups and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineIndicator />

      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="brand-gradient flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-md">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Smart Stay
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Society Gate &amp; Community Portal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={cycleTheme}
            aria-label="Toggle theme"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
          >
            <ThemeIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 pb-10 pt-2">
        <div className="grid w-full items-center gap-8 lg:grid-cols-12">
          {/* Left Hero Column */}
          <div className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/90 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-cyan-500" />
              <span>Real-time Gate Security &amp; Resident Approvals</span>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
              Seamless entry control for{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 bg-clip-text text-transparent dark:from-indigo-400 dark:via-violet-400 dark:to-cyan-300">
                every gate and flat.
              </span>
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              Verify 6-digit guest passes in seconds, approve walk-in visitors in real time,
              and manage society notices, polls, and maintenance complaints from one mobile-first workspace.
            </p>

            <div className="grid grid-cols-3 gap-3 pt-1">
              {[
                { label: '6-Digit Passes', value: '24h One-Time' },
                { label: 'Live Alerts', value: 'Socket.io' },
                { label: 'Flat Polls', value: '1 Vote / Flat' },
              ].map((stat) => (
                <div key={stat.label} className="glass-card p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </p>
                  <p className="font-display mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Auth Card */}
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="glass-card p-5 sm:p-7 lg:col-span-6"
          >
            {/* Role Selector */}
            <div
              role="tablist"
              aria-label="Select sign-in role"
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-slate-700/80 dark:bg-slate-900/70"
            >
              {(
                [
                  { id: 'resident', label: 'Resident', icon: Building2 },
                  { id: 'guard', label: 'Guard', icon: ShieldCheck },
                  { id: 'admin', label: 'Admin', icon: UserCheck },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = role === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchRole(tab.id)}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition sm:text-sm ${
                      active
                        ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-800 dark:text-cyan-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {role === 'resident'
                  ? 'Resident OTP Sign In'
                  : role === 'guard'
                  ? 'Security Gate Sign In'
                  : 'Society Admin Sign In'}
              </h2>
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
              >
                {error}
              </div>
            ) : null}

            {/* Resident Form */}
            {role === 'resident' ? (
              <form
                onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}
                className="mt-4 space-y-4"
              >
                <div>
                  <label
                    htmlFor="resident-flat"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Flat Number
                  </label>
                  <input
                    id="resident-flat"
                    type="text"
                    required
                    disabled={otpSent}
                    value={flatNumber}
                    onChange={(e) => setFlatNumber(e.target.value)}
                    placeholder="e.g. A-101"
                    className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 uppercase placeholder:normal-case dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="resident-phone"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Registered Phone
                  </label>
                  <div className="relative">
                    <Smartphone
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="resident-phone"
                      type="tel"
                      required
                      disabled={otpSent}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {otpSent ? (
                  <div className="space-y-3 pt-1">
                    <OtpCodeInput
                      label="6-Digit OTP"
                      value={otp}
                      onChange={setOtp}
                      idPrefix="resident-otp"
                    />
                    {devHint ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Dev OTP code: <span className="font-mono font-bold">{devHint}</span>
                      </p>
                    ) : null}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtp('');
                          setError('');
                        }}
                        className="text-xs font-semibold text-slate-600 underline-offset-2 hover:underline dark:text-slate-400"
                      >
                        Change Flat / Phone
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="brand-gradient inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                      >
                        <span>{loading ? 'Verifying…' : 'Verify & Sign In'}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={loading}
                    className="brand-gradient flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <span>{loading ? 'Sending OTP…' : 'Send OTP'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                <div className="border-t border-slate-200/70 pt-3.5 text-center dark:border-slate-800">
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:text-indigo-800 dark:text-cyan-300 dark:hover:text-cyan-200"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>New Resident? Request Flat Approval</span>
                  </Link>
                </div>
              </form>
            ) : null}

            {/* Guard Form */}
            {role === 'guard' ? (
              <form onSubmit={handleGuardLogin} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="guard-id"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Guard ID
                  </label>
                  <input
                    id="guard-id"
                    type="text"
                    required
                    value={guardId}
                    onChange={(e) => setGuardId(e.target.value)}
                    placeholder="e.g. GRD-01"
                    className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 uppercase placeholder:normal-case dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="guard-pin"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Gate PIN
                  </label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="guard-pin"
                      type="password"
                      inputMode="numeric"
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="4 to 6 digit PIN"
                      className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="brand-gradient flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                >
                  <span>{loading ? 'Signing in…' : 'Open Guard Console'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : null}

            {/* Admin Form */}
            {role === 'admin' ? (
              <form onSubmit={handleAdminLogin} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="admin-email"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Admin Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@smartstay.app"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Password
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="brand-gradient flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                >
                  <span>{loading ? 'Signing in…' : 'Open Admin Console'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : null}

            {/* Cloud Workspace Google Sign-In */}
            <div className="mt-5">
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  or continue with Google
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <button
                type="button"
                disabled={loading || googleLoading}
                onClick={() => void handleGoogleSignIn()}
                className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{googleLoading ? 'Connecting Google…' : 'Continue with Google'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
