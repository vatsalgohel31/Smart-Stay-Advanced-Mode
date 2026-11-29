import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, ShieldCheck, UserPlus } from 'lucide-react';
import { OfflineIndicator } from '../components/ui/Feedback';
import { ApiError, authApi } from '../lib/api';
import { registerResidentSchema } from '../lib/schemas';

export function RegisterPage() {
  const reduced = useReducedMotion();
  const [fullName, setFullName] = useState('');
  const [flatNumber, setFlatNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  const { data: flatsData } = useQuery({
    queryKey: ['public', 'flats'],
    queryFn: () => authApi.getFlats(),
  });

  const flats = flatsData?.flats ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsed = registerResidentSchema.safeParse({ fullName, flatNumber, phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check all registration fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.register(parsed.data);
      setSubmittedMsg(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to submit registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineIndicator />

      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4">
        <Link
          to="/login"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Sign In</span>
        </Link>
        <div className="flex items-center gap-2">
          <div className="brand-gradient flex h-8 w-8 items-center justify-center rounded-lg text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Smart Stay
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 pb-10">
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card w-full p-6 sm:p-7"
        >
          {submittedMsg ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Request Sent to Admin
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {submittedMsg}
              </p>
              <Link
                to="/login"
                className="brand-gradient inline-flex min-h-[46px] w-full items-center justify-center rounded-xl text-sm font-semibold text-white"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                  <UserPlus className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Resident Registration
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Admin approval activates OTP access for your flat.
                  </p>
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  {error}
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="reg-name"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rohan Kulkarni"
                    className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-flat"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Flat Number
                  </label>
                  {flats.length > 0 ? (
                    <select
                      id="reg-flat"
                      required
                      value={flatNumber}
                      onChange={(e) => setFlatNumber(e.target.value)}
                      className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="">Select flat</option>
                      {flats.map((f) => (
                        <option key={f.id} value={f.flatNumber}>
                          {f.flatNumber} (Wing {f.wing || '-'}, Floor {f.floor})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="reg-flat"
                      type="text"
                      required
                      value={flatNumber}
                      onChange={(e) => setFlatNumber(e.target.value)}
                      placeholder="e.g. A-102"
                      className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="font-mono min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="brand-gradient flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                >
                  {submitting ? 'Submitting Request…' : 'Submit Registration Request'}
                </button>
              </form>
            </>
          )}
        </motion.div>
      </main>
    </div>
  );
}
