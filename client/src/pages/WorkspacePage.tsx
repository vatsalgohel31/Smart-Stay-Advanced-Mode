import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  KeyRound,
  LogOut,
  Megaphone,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Ticket,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  EmptyState,
  LivePulseDot,
  OfflineIndicator,
  PWAInstallButton,
  SkeletonList,
  StatusBadge,
} from '../components/ui/Feedback';
import { useFirebase } from '../context/FirebaseContext';
import {
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import type { ComplaintCategory } from '../types/api';

type WorkspaceTab = 'passes' | 'complaints' | 'notices' | 'profile';

interface GuestPassDoc {
  id: string;
  ownerUid: string;
  flatNumber: string;
  guestName: string;
  purpose: string;
  code: string;
  status: 'active' | 'used' | 'revoked';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface CloudComplaintDoc {
  id: string;
  ownerUid: string;
  flatNumber: string;
  category: ComplaintCategory;
  title: string;
  description: string;
  status: 'open' | 'resolved';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface CloudNoticeDoc {
  id: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  visibility: 'society';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

const COMPLAINT_CATEGORIES: { value: ComplaintCategory; label: string }[] = [
  { value: 'water', label: 'Water' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'lift', label: 'Lift' },
  { value: 'parking', label: 'Parking' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'security', label: 'Security' },
  { value: 'other', label: 'Other' },
];

const PURPOSE_PRESETS = ['Family Visit', 'Parcel Delivery', 'Househelp', 'Maintenance'];

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function formatTimestamp(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTimestampMillis(ts?: Timestamp): number {
  if (!ts || typeof ts.toMillis !== 'function') return Date.now();
  return ts.toMillis();
}

export function WorkspacePage() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const {
    firebaseUser,
    profile,
    privateInfo,
    isCloudAdmin,
    signOutGoogle,
    updateCloudProfile,
  } = useFirebase();

  const theme = useAppStore((s) => s.theme);
  const cycleTheme = useAppStore((s) => s.cycleTheme);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const pushToast = useAppStore((s) => s.pushToast);
  const clearToasts = useAppStore((s) => s.clearToasts);
  const openConfirm = useAppStore((s) => s.openConfirm);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('passes');
  const [signingOut, setSigningOut] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const reportFirestoreError = (err: unknown, op: OperationType, path: string | null) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (formatted) {
      setFatalError(formatted instanceof Error ? formatted : new Error(String(formatted)));
    }
  };

  // Realtime collections
  const [passes, setPasses] = useState<GuestPassDoc[]>([]);
  const [passesLoading, setPassesLoading] = useState(true);
  const [complaints, setComplaints] = useState<CloudComplaintDoc[]>([]);
  const [complaintsLoading, setComplaintsLoading] = useState(true);
  const [notices, setNotices] = useState<CloudNoticeDoc[]>([]);
  const [noticesLoading, setNoticesLoading] = useState(true);

  // Guest Pass Form
  const [passFlat, setPassFlat] = useState('');
  const [guestName, setGuestName] = useState('');
  const [purpose, setPurpose] = useState('Family Visit');
  const [passCode, setPassCode] = useState(generateSixDigitCode);
  const [passError, setPassError] = useState('');
  const [passSubmitting, setPassSubmitting] = useState(false);

  // Complaint Form
  const [complaintFlat, setComplaintFlat] = useState('');
  const [complaintCategory, setComplaintCategory] = useState<ComplaintCategory>('water');
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintDesc, setComplaintDesc] = useState('');
  const [complaintError, setComplaintError] = useState('');
  const [complaintSubmitting, setComplaintSubmitting] = useState(false);

  // Notice Form (Admin only)
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeError, setNoticeError] = useState('');
  const [noticeSubmitting, setNoticeSubmitting] = useState(false);

  // Profile Form
  const [profileName, setProfileName] = useState('');
  const [profileFlat, setProfileFlat] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.emailVerified && firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL
  );

  // Sync profile form & flat defaults from Firestore profile
  useEffect(() => {
    if (profile) {
      setProfileName(profile.displayName || '');
      setProfileFlat(profile.flatNumber || '');
      if (profile.flatNumber) {
        setPassFlat((prev) => prev || profile.flatNumber);
        setComplaintFlat((prev) => prev || profile.flatNumber);
      }
    }
  }, [profile]);

  useEffect(() => {
    if (privateInfo) {
      setProfilePhone(privateInfo.phone || '');
    }
  }, [privateInfo]);

  // Realtime Firestore listeners
  useEffect(() => {
    if (!firebaseUser) return;

    const passesRef = collection(db, 'guestPasses');
    const passesQuery = isBootstrappedAdmin
      ? query(passesRef)
      : query(passesRef, where('ownerUid', '==', firebaseUser.uid));

    const unsubPasses = onSnapshot(
      passesQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GuestPassDoc, 'id'>),
        }));
        items.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setPasses(items);
        setPassesLoading(false);
      },
      (err) => {
        setPassesLoading(false);
        reportFirestoreError(err, OperationType.LIST, 'guestPasses');
      }
    );

    const complaintsRef = collection(db, 'firestoreComplaints');
    const complaintsQuery = isBootstrappedAdmin
      ? query(complaintsRef)
      : query(complaintsRef, where('ownerUid', '==', firebaseUser.uid));

    const unsubComplaints = onSnapshot(
      complaintsQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CloudComplaintDoc, 'id'>),
        }));
        items.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setComplaints(items);
        setComplaintsLoading(false);
      },
      (err) => {
        setComplaintsLoading(false);
        reportFirestoreError(err, OperationType.LIST, 'firestoreComplaints');
      }
    );

    const noticesQuery = query(
      collection(db, 'societyNotices'),
      where('visibility', '==', 'society')
    );

    const unsubNotices = onSnapshot(
      noticesQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CloudNoticeDoc, 'id'>),
        }));
        items.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setNotices(items);
        setNoticesLoading(false);
      },
      (err) => {
        setNoticesLoading(false);
        reportFirestoreError(err, OperationType.LIST, 'societyNotices');
      }
    );

    return () => {
      unsubPasses();
      unsubComplaints();
      unsubNotices();
    };
  }, [firebaseUser, isBootstrappedAdmin]);

  const stats = useMemo(() => {
    const activePasses = passes.filter((p) => p.status === 'active').length;
    const openComplaints = complaints.filter((c) => c.status === 'open').length;
    return {
      activePasses,
      totalPasses: passes.length,
      openComplaints,
      totalNotices: notices.length,
    };
  }, [passes, complaints, notices]);

  const navItems = [
    {
      id: 'passes' as const,
      label: 'Guest Passes',
      shortLabel: 'Passes',
      icon: Ticket,
      badge: stats.activePasses,
    },
    {
      id: 'complaints' as const,
      label: 'Complaints',
      shortLabel: 'Issues',
      icon: AlertTriangle,
      badge: stats.openComplaints,
    },
    {
      id: 'notices' as const,
      label: 'Society Notices',
      shortLabel: 'Notices',
      icon: Megaphone,
      badge: stats.totalNotices,
    },
    {
      id: 'profile' as const,
      label: 'Flat & Profile',
      shortLabel: 'Profile',
      icon: UserCheck,
    },
  ];

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel = theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutGoogle();
      clearToasts();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setPassError('');

    const cleanFlat = passFlat.trim().toUpperCase().replace(/\s+/g, '');
    const cleanGuest = guestName.trim();
    const cleanPurpose = purpose.trim();
    const cleanCode = passCode.trim();

    if (!BLUEPRINT_LIMITS.flatPattern.test(cleanFlat)) {
      setPassError('Flat number must be 2–20 uppercase letters, numbers, or hyphens (e.g. A-101).');
      return;
    }
    if (cleanGuest.length < 2 || cleanGuest.length > BLUEPRINT_LIMITS.maxGuestName) {
      setPassError(`Guest name must be 2–${BLUEPRINT_LIMITS.maxGuestName} characters.`);
      return;
    }
    if (cleanPurpose.length < 2 || cleanPurpose.length > BLUEPRINT_LIMITS.maxPurpose) {
      setPassError(`Purpose must be 2–${BLUEPRINT_LIMITS.maxPurpose} characters.`);
      return;
    }
    if (!BLUEPRINT_LIMITS.codePattern.test(cleanCode)) {
      setPassError('Pass code must be exactly 6 digits.');
      return;
    }

    setPassSubmitting(true);
    const newDocRef = doc(collection(db, 'guestPasses'));
    const path = `guestPasses/${newDocRef.id}`;
    try {
      await setDoc(newDocRef, {
        ownerUid: firebaseUser.uid,
        flatNumber: cleanFlat,
        guestName: cleanGuest,
        purpose: cleanPurpose,
        code: cleanCode,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setGuestName('');
      setPassCode(generateSixDigitCode());
      pushToast({
        kind: 'success',
        title: 'Guest Pass Issued',
        message: `Share code ${cleanCode} with ${cleanGuest}.`,
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setPassSubmitting(false);
    }
  };

  const handleUpdatePassStatus = async (passId: string, status: 'used' | 'revoked') => {
    const path = `guestPasses/${passId}`;
    try {
      await updateDoc(doc(db, 'guestPasses', passId), {
        status,
        updatedAt: serverTimestamp(),
      });
      pushToast({
        kind: status === 'used' ? 'success' : 'info',
        title: status === 'used' ? 'Pass Marked Used' : 'Pass Revoked',
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeletePass = (pass: GuestPassDoc) => {
    openConfirm({
      title: 'Delete Guest Pass?',
      message: `Remove the pass for ${pass.guestName} (${pass.code})?`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        const path = `guestPasses/${pass.id}`;
        try {
          await deleteDoc(doc(db, 'guestPasses', pass.id));
          pushToast({ kind: 'info', title: 'Guest pass deleted' });
        } catch (err) {
          reportFirestoreError(err, OperationType.DELETE, path);
        }
      },
    });
  };

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setComplaintError('');

    const cleanFlat = complaintFlat.trim().toUpperCase().replace(/\s+/g, '');
    const cleanTitle = complaintTitle.trim();
    const cleanDesc = complaintDesc.trim();

    if (!BLUEPRINT_LIMITS.flatPattern.test(cleanFlat)) {
      setComplaintError('Flat number must be 2–20 uppercase letters, numbers, or hyphens (e.g. A-101).');
      return;
    }
    if (cleanTitle.length < 3 || cleanTitle.length > BLUEPRINT_LIMITS.maxTitle) {
      setComplaintError(`Title must be 3–${BLUEPRINT_LIMITS.maxTitle} characters.`);
      return;
    }
    if (cleanDesc.length < 5 || cleanDesc.length > BLUEPRINT_LIMITS.maxDescription) {
      setComplaintError(`Description must be 5–${BLUEPRINT_LIMITS.maxDescription} characters.`);
      return;
    }

    setComplaintSubmitting(true);
    const newDocRef = doc(collection(db, 'firestoreComplaints'));
    const path = `firestoreComplaints/${newDocRef.id}`;
    try {
      await setDoc(newDocRef, {
        ownerUid: firebaseUser.uid,
        flatNumber: cleanFlat,
        category: complaintCategory,
        title: cleanTitle,
        description: cleanDesc,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setComplaintTitle('');
      setComplaintDesc('');
      pushToast({
        kind: 'success',
        title: 'Complaint Submitted',
        message: 'Maintenance team has been notified in real time.',
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setComplaintSubmitting(false);
    }
  };

  const handleToggleComplaintStatus = async (item: CloudComplaintDoc) => {
    const nextStatus = item.status === 'open' ? 'resolved' : 'open';
    const path = `firestoreComplaints/${item.id}`;
    try {
      await updateDoc(doc(db, 'firestoreComplaints', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      pushToast({
        kind: nextStatus === 'resolved' ? 'success' : 'info',
        title: nextStatus === 'resolved' ? 'Complaint Resolved' : 'Complaint Reopened',
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteComplaint = (item: CloudComplaintDoc) => {
    openConfirm({
      title: 'Delete Complaint?',
      message: `Delete "${item.title}" permanently?`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        const path = `firestoreComplaints/${item.id}`;
        try {
          await deleteDoc(doc(db, 'firestoreComplaints', item.id));
          pushToast({ kind: 'info', title: 'Complaint deleted' });
        } catch (err) {
          reportFirestoreError(err, OperationType.DELETE, path);
        }
      },
    });
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isCloudAdmin) return;
    setNoticeError('');

    const cleanTitle = noticeTitle.trim();
    const cleanBody = noticeBody.trim();
    const authorName = (
      profile?.displayName ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'Society Admin'
    ).slice(0, BLUEPRINT_LIMITS.maxDisplayName);

    if (cleanTitle.length < 3 || cleanTitle.length > BLUEPRINT_LIMITS.maxTitle) {
      setNoticeError(`Notice title must be 3–${BLUEPRINT_LIMITS.maxTitle} characters.`);
      return;
    }
    if (cleanBody.length < 5 || cleanBody.length > BLUEPRINT_LIMITS.maxNoticeBody) {
      setNoticeError(`Notice body must be 5–${BLUEPRINT_LIMITS.maxNoticeBody} characters.`);
      return;
    }

    setNoticeSubmitting(true);
    const newDocRef = doc(collection(db, 'societyNotices'));
    const path = `societyNotices/${newDocRef.id}`;
    try {
      await setDoc(newDocRef, {
        authorUid: firebaseUser.uid,
        authorName,
        title: cleanTitle,
        body: cleanBody,
        visibility: 'society',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNoticeTitle('');
      setNoticeBody('');
      pushToast({
        kind: 'success',
        title: 'Notice Published',
        message: 'Visible to all signed-in society members.',
      });
    } catch (err) {
      reportFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setNoticeSubmitting(false);
    }
  };

  const handleDeleteNotice = (notice: CloudNoticeDoc) => {
    openConfirm({
      title: 'Delete Notice?',
      message: `Remove "${notice.title}" from the society board?`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        const path = `societyNotices/${notice.id}`;
        try {
          await deleteDoc(doc(db, 'societyNotices', notice.id));
          pushToast({ kind: 'info', title: 'Notice deleted' });
        } catch (err) {
          reportFirestoreError(err, OperationType.DELETE, path);
        }
      },
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSaving(true);
    try {
      await updateCloudProfile({
        displayName: profileName,
        flatNumber: profileFlat,
        phone: profilePhone,
      });
      pushToast({
        kind: 'success',
        title: 'Profile Updated',
        message: 'Your flat and contact details are saved to Cloud Firestore.',
      });
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const copyPassCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      pushToast({ kind: 'success', title: `Copied code ${code}` });
    } catch {
      pushToast({ kind: 'info', title: `Pass code: ${code}` });
    }
  };

  const displayName =
    profile?.displayName ||
    firebaseUser?.displayName ||
    firebaseUser?.email?.split('@')[0] ||
    'Resident';

  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineIndicator />

      {/* Top Glass Header */}
      <header className="glass-header sticky top-0 z-30 h-14 border-b px-3 sm:px-5">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
                  Smart Stay
                </span>
                {profile?.flatNumber ? (
                  <span className="font-mono rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                    {profile.flatNumber}
                  </span>
                ) : null}
                <span className="hidden rounded-md bg-cyan-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300 sm:inline-block">
                  {isCloudAdmin ? 'Admin' : 'Cloud'}
                </span>
              </div>
              <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
                {displayName} • {firebaseUser?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <LivePulseDot label="Synced" />
            <PWAInstallButton />

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Switch theme (current: ${themeLabel})`}
              title={`Theme: ${themeLabel}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.96] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ThemeIcon className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{themeLabel}</span>
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-2.5 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.96] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-3 py-5 pb-24 sm:px-5 lg:pb-8">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Workspace Navigation"
          className={`hidden shrink-0 transition-all duration-200 lg:block ${
            sidebarCollapsed ? 'w-[76px]' : 'w-60'
          }`}
        >
          <div className="glass-card sticky top-20 flex flex-col gap-1.5 p-2.5">
            <div className="flex items-center justify-between px-2 py-1.5">
              {!sidebarCollapsed ? (
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Cloud Workspace
                </span>
              ) : null}
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition active:scale-[0.98] ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  {!sidebarCollapsed ? (
                    <span className="flex-1 truncate">{item.label}</span>
                  ) : null}
                  {!sidebarCollapsed && item.badge && item.badge > 0 ? (
                    <span
                      className={`font-mono rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                {activeTab === 'passes'
                  ? 'Pre-Approved Guest Passes'
                  : activeTab === 'complaints'
                  ? 'Society Maintenance Desk'
                  : activeTab === 'notices'
                  ? 'Society Notice Board'
                  : 'Flat & Profile Settings'}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Real-time Cloud Firestore workspace synced to your Google account.
              </p>
            </div>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="glass-card p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Passes
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-indigo-700 dark:text-cyan-300">
                {stats.activePasses}
              </p>
            </div>
            <div className="glass-card p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Open Issues
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-amber-600 dark:text-amber-300">
                {stats.openComplaints}
              </p>
            </div>
            <div className="glass-card p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Notices
              </p>
              <p className="font-display mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {stats.totalNotices}
              </p>
            </div>
            <div className="glass-card p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Linked Flat
              </p>
              <p className="font-mono mt-1 truncate text-lg font-bold text-slate-900 dark:text-white">
                {profile?.flatNumber || 'Unset'}
              </p>
            </div>
          </div>

          {!profile?.flatNumber && activeTab !== 'profile' ? (
            <div className="glass-card flex flex-wrap items-center justify-between gap-3 border-indigo-200/80 bg-indigo-50/70 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/10">
              <p className="text-sm font-medium text-indigo-900 dark:text-cyan-200">
                Link your flat number (e.g. <span className="font-mono font-bold">A-101</span>) to auto-fill guest passes and maintenance tickets.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="brand-gradient inline-flex min-h-[40px] items-center rounded-xl px-4 text-xs font-semibold text-white"
              >
                Set Flat Number
              </button>
            </div>
          ) : null}

          <motion.div
            key={activeTab}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {/* GUEST PASSES TAB */}
            {activeTab === 'passes' ? (
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleCreatePass}
                  className="glass-card space-y-4 p-5 lg:col-span-5 lg:self-start"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Issue 6-Digit Pass
                    </h2>
                    <KeyRound className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
                  </div>

                  {passError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      {passError}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="pass-flat"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Flat No.
                      </label>
                      <input
                        id="pass-flat"
                        type="text"
                        required
                        value={passFlat}
                        onChange={(e) => setPassFlat(e.target.value)}
                        placeholder="A-101"
                        className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pass-code"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        6-Digit Code
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="pass-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={passCode}
                          onChange={(e) => setPassCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-center text-sm font-bold tracking-widest text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-cyan-300"
                        />
                        <button
                          type="button"
                          onClick={() => setPassCode(generateSixDigitCode())}
                          aria-label="Generate new code"
                          className="inline-flex h-[44px] w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="pass-guest"
                      className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Guest Name
                    </label>
                    <input
                      id="pass-guest"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.maxGuestName}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Rohan Sharma"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pass-purpose"
                      className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Visit Purpose
                    </label>
                    <input
                      id="pass-purpose"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.maxPurpose}
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="Family Visit, Delivery, Technician..."
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {PURPOSE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPurpose(preset)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                            purpose === preset
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-cyan-400 dark:bg-cyan-500/15 dark:text-cyan-300'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={passSubmitting}
                    className="brand-gradient flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{passSubmitting ? 'Creating Pass…' : 'Create Guest Pass'}</span>
                  </button>
                </form>

                <div className="space-y-3 lg:col-span-7">
                  {passesLoading ? (
                    <SkeletonList rows={3} />
                  ) : passes.length === 0 ? (
                    <EmptyState
                      title="No guest passes yet"
                      description="Issue a 6-digit pre-approval code on the left to sync it in real time."
                    />
                  ) : (
                    passes.map((item) => (
                      <div key={item.id} className="glass-card p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                                {item.guestName}
                              </h3>
                              <span className="font-mono rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {item.flatNumber}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-semibold capitalize ${
                                  item.status === 'active'
                                    ? 'status-approved'
                                    : item.status === 'used'
                                    ? 'status-exited'
                                    : 'status-denied'
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                              {item.purpose} • {formatTimestamp(item.createdAt)}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => void copyPassCode(item.code)}
                            title="Copy 6-digit code"
                            className="font-mono inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-bold tracking-widest text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-cyan-300"
                          >
                            <span>{item.code}</span>
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                          {item.status === 'active' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleUpdatePassStatus(item.id, 'used')}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Mark Used</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUpdatePassStatus(item.id, 'revoked')}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Revoke</span>
                              </button>
                            </>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => handleDeletePass(item)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            {/* COMPLAINTS TAB */}
            {activeTab === 'complaints' ? (
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateComplaint}
                  className="glass-card space-y-4 p-5 lg:col-span-5 lg:self-start"
                >
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Raise Maintenance Ticket
                  </h2>

                  {complaintError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      {complaintError}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="comp-flat"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Flat No.
                      </label>
                      <input
                        id="comp-flat"
                        type="text"
                        required
                        value={complaintFlat}
                        onChange={(e) => setComplaintFlat(e.target.value)}
                        placeholder="A-101"
                        className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="comp-category"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Category
                      </label>
                      <select
                        id="comp-category"
                        value={complaintCategory}
                        onChange={(e) => setComplaintCategory(e.target.value as ComplaintCategory)}
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        {COMPLAINT_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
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
                      maxLength={BLUEPRINT_LIMITS.maxTitle}
                      value={complaintTitle}
                      onChange={(e) => setComplaintTitle(e.target.value)}
                      placeholder="e.g. Low water pressure in Tower A"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                      rows={3}
                      required
                      maxLength={BLUEPRINT_LIMITS.maxDescription}
                      value={complaintDesc}
                      onChange={(e) => setComplaintDesc(e.target.value)}
                      placeholder="Describe the issue and preferred timing..."
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={complaintSubmitting}
                    className="brand-gradient flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{complaintSubmitting ? 'Submitting…' : 'Submit Complaint'}</span>
                  </button>
                </form>

                <div className="space-y-3 lg:col-span-7">
                  {complaintsLoading ? (
                    <SkeletonList rows={3} />
                  ) : complaints.length === 0 ? (
                    <EmptyState
                      title="No complaints filed"
                      description="Everything looks smooth! Raise a ticket on the left if something needs attention."
                    />
                  ) : (
                    complaints.map((item) => (
                      <div key={item.id} className="glass-card p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {item.flatNumber}
                              </span>
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold capitalize text-indigo-700 dark:bg-indigo-500/15 dark:text-cyan-300">
                                {item.category}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {formatTimestamp(item.createdAt)}
                              </span>
                            </div>
                            <h3 className="font-display mt-2 text-base font-bold text-slate-900 dark:text-white">
                              {item.title}
                            </h3>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                              {item.description}
                            </p>
                          </div>
                          <StatusBadge status={item.status} />
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                          {isCloudAdmin ? (
                            <button
                              type="button"
                              onClick={() => void handleToggleComplaintStatus(item)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-cyan-300"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {item.status === 'open' ? 'Mark Resolved' : 'Reopen Ticket'}
                              </span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => handleDeleteComplaint(item)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            {/* NOTICES TAB */}
            {activeTab === 'notices' ? (
              <div className="grid gap-5 lg:grid-cols-12">
                {isCloudAdmin ? (
                  <form
                    onSubmit={handleCreateNotice}
                    className="glass-card space-y-4 p-5 lg:col-span-5 lg:self-start"
                  >
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Publish Society Notice
                    </h2>

                    {noticeError ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        {noticeError}
                      </div>
                    ) : null}

                    <div>
                      <label
                        htmlFor="notice-title"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Title
                      </label>
                      <input
                        id="notice-title"
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.maxTitle}
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                        placeholder="e.g. Scheduled Water Tank Cleaning"
                        className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="notice-body"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Announcement
                      </label>
                      <textarea
                        id="notice-body"
                        rows={4}
                        required
                        maxLength={BLUEPRINT_LIMITS.maxNoticeBody}
                        value={noticeBody}
                        onChange={(e) => setNoticeBody(e.target.value)}
                        placeholder="Share society updates, schedules, or guidelines..."
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={noticeSubmitting}
                      className="brand-gradient flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                    >
                      <Megaphone className="h-4 w-4" />
                      <span>{noticeSubmitting ? 'Publishing…' : 'Publish Notice'}</span>
                    </button>
                  </form>
                ) : null}

                <div className={`space-y-3 ${isCloudAdmin ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
                  {noticesLoading ? (
                    <SkeletonList rows={3} />
                  ) : notices.length === 0 ? (
                    <EmptyState
                      title="No society notices posted"
                      description={
                        isCloudAdmin
                          ? 'Publish an announcement to share it live with all signed-in residents.'
                          : 'Announcements from your society admin will appear here automatically.'
                      }
                    />
                  ) : (
                    notices.map((notice) => (
                      <article key={notice.id} className="glass-card p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-indigo-700 dark:text-cyan-300">
                                {notice.authorName}
                              </span>
                              <span>•</span>
                              <span>{formatTimestamp(notice.createdAt)}</span>
                            </div>
                            <h3 className="font-display mt-1 text-lg font-bold text-slate-900 dark:text-white">
                              {notice.title}
                            </h3>
                            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                              {notice.body}
                            </p>
                          </div>

                          {isCloudAdmin ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteNotice(notice)}
                              aria-label="Delete notice"
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            ) : null}

            {/* PROFILE TAB */}
            {activeTab === 'profile' ? (
              <div className="grid gap-5 lg:grid-cols-12">
                <div className="glass-card flex flex-col items-start gap-4 p-5 lg:col-span-5">
                  <div className="flex items-center gap-3.5">
                    {firebaseUser?.photoURL ? (
                      <img
                        src={firebaseUser.photoURL}
                        alt={displayName}
                        className="h-14 w-14 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold text-white">
                        {displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="font-display truncate text-lg font-bold text-slate-900 dark:text-white">
                        {displayName}
                      </h2>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {firebaseUser?.email}
                      </p>
                      <span className="mt-1.5 inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700 dark:bg-indigo-500/20 dark:text-cyan-300">
                        {isCloudAdmin ? 'Society Admin' : 'Verified Resident'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Your contact email and phone number are stored in a private profile record accessible only to you and verified society admins.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveProfile}
                  className="glass-card space-y-4 p-5 lg:col-span-7"
                >
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Update Flat &amp; Contact Details
                  </h2>

                  {profileError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      {profileError}
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="prof-name"
                      className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Display Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.maxDisplayName}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="prof-flat"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Flat Number
                      </label>
                      <input
                        id="prof-flat"
                        type="text"
                        value={profileFlat}
                        onChange={(e) => setProfileFlat(e.target.value)}
                        placeholder="e.g. A-101"
                        className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 uppercase dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prof-phone"
                        className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        Phone Number
                      </label>
                      <input
                        id="prof-phone"
                        type="tel"
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        placeholder="+91 9876543210"
                        className="font-mono min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="brand-gradient inline-flex min-h-[46px] items-center justify-center rounded-xl px-6 text-sm font-semibold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60"
                  >
                    {profileSaving ? 'Saving…' : 'Save Profile'}
                  </button>
                </form>
              </div>
            ) : null}
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Workspace Mobile Navigation"
        className="glass-header fixed inset-x-0 bottom-0 z-30 h-16 border-t px-1.5 lg:hidden"
      >
        <div className="mx-auto flex h-full max-w-xl items-center justify-around gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex min-h-[46px] min-w-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[11px] font-semibold transition active:scale-[0.96] ${
                  active
                    ? 'text-indigo-700 dark:text-cyan-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.badge && item.badge > 0 ? (
                    <span className="font-mono absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="max-w-full truncate">{item.shortLabel}</span>
                {active ? (
                  <span className="absolute bottom-0.5 h-0.5 w-6 rounded-full bg-indigo-600 dark:bg-cyan-400" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
