export type UserRole = 'guard' | 'resident' | 'admin';
export type VisitorStatus = 'pending' | 'approved' | 'denied' | 'inside' | 'exited';
export type VisitorEntryType = 'code' | 'walkin';
export type RegistrationStatus = 'pending' | 'approved' | 'rejected';
export type ComplaintCategory =
  | 'water'
  | 'electricity'
  | 'lift'
  | 'parking'
  | 'cleaning'
  | 'security'
  | 'other';
export type ComplaintStatus = 'open' | 'resolved';

export interface FlatRecord {
  id: string;
  flatNumber: string;
  wing: string;
  floor: number;
  createdAt: string;
}

export interface UserRecord {
  id: string;
  fullName: string;
  role: UserRole;
  email: string | null;
  passwordHash: string | null;
  guardId: string | null;
  pinHash: string | null;
  phone: string | null;
  flatId: string | null;
  flatNumber: string | null;
  isApproved: boolean;
  refreshTokenHash: string | null;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  fullName: string;
  role: UserRole;
  email: string | null;
  guardId: string | null;
  phone: string | null;
  flatId: string | null;
  flatNumber: string | null;
  isApproved: boolean;
  createdAt: string;
}

export interface RegistrationRequestRecord {
  id: string;
  fullName: string;
  flatNumber: string;
  phone: string;
  status: RegistrationStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface VisitorRecord {
  id: string;
  guestName: string;
  guestPhone: string;
  flatId: string;
  flatNumber: string;
  purpose: string;
  entryType: VisitorEntryType;
  preapprovalCode: string | null;
  codeExpiresAt: string | null;
  codeUsedAt: string | null;
  status: VisitorStatus;
  createdBy: string | null;
  approvedBy: string | null;
  enteredAt: string | null;
  exitedAt: string | null;
  createdAt: string;
}

export interface NoticeRecord {
  id: string;
  title: string;
  body: string;
  authorId: string | null;
  authorName: string;
  createdAt: string;
}

export interface MessageRecord {
  id: string;
  senderId: string;
  senderName: string;
  flatNumber: string;
  body: string;
  createdAt: string;
}

export interface PollOptionRecord {
  id: string;
  pollId: string;
  label: string;
  sortOrder: number;
}

export interface PollVoteRecord {
  id: string;
  pollId: string;
  optionId: string;
  flatId: string;
  voterId: string;
  createdAt: string;
}

export interface PollRecord {
  id: string;
  question: string;
  isClosed: boolean;
  createdBy: string | null;
  createdAt: string;
  closedAt: string | null;
  options: PollOptionRecord[];
  votes: PollVoteRecord[];
}

export interface ComplaintRecord {
  id: string;
  flatId: string;
  flatNumber: string;
  residentId: string;
  residentName: string;
  category: ComplaintCategory;
  title: string;
  description: string;
  status: ComplaintStatus;
  resolvedAt: string | null;
  createdAt: string;
}

export function toSafeUser(user: UserRecord): SafeUser {
  return {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    email: user.email,
    guardId: user.guardId,
    phone: user.phone,
    flatId: user.flatId,
    flatNumber: user.flatNumber,
    isApproved: user.isApproved,
    createdAt: user.createdAt,
  };
}

export function normalizeFlatNumber(flatNumber: string): string {
  return flatNumber.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isValidPhone(phone: string): boolean {
  const digits = normalizePhone(phone);
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidSixDigitCode(code: string): boolean {
  return /^\d{6}$/.test(code.trim());
}

export function generateSixDigitCode(existingCodes: Set<string> = new Set()): string {
  for (let i = 0; i < 100; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!existingCodes.has(code)) return code;
  }
  return String(Math.floor(100000 + (Date.now() % 900000)));
}

export function computeExpiryIso(from: Date = new Date(), hours = 24): string {
  return new Date(from.getTime() + hours * 60 * 60 * 1000).toISOString();
}

export function validatePreapprovalCode(
  visitors: VisitorRecord[],
  rawCode: string,
  now: Date = new Date()
): { ok: boolean; error?: string; visitor?: VisitorRecord } {
  const code = rawCode.trim();
  if (!isValidSixDigitCode(code)) {
    return { ok: false, error: 'Enter a valid 6-digit numeric code.' };
  }

  const match = visitors.find((v) => v.entryType === 'code' && v.preapprovalCode === code);
  if (!match) {
    return { ok: false, error: 'No guest pass matches this 6-digit code.' };
  }

  if (match.codeUsedAt !== null || match.status === 'inside' || match.status === 'exited') {
    return { ok: false, error: 'This 6-digit code has already been used.' };
  }

  if (match.codeExpiresAt && new Date(match.codeExpiresAt).getTime() < now.getTime()) {
    return { ok: false, error: 'This 6-digit code has expired after 24 hours.' };
  }

  if (match.status === 'denied') {
    return { ok: false, error: 'This guest pass was revoked.' };
  }

  return { ok: true, visitor: match };
}

export function canTransitionVisitorStatus(
  current: VisitorStatus,
  next: VisitorStatus
): { allowed: boolean; reason?: string } {
  if (current === next) {
    return { allowed: false, reason: `Visitor is already ${current}.` };
  }
  switch (next) {
    case 'approved':
    case 'denied':
      return current === 'pending'
        ? { allowed: true }
        : { allowed: false, reason: 'Only pending requests can be approved or denied.' };
    case 'inside':
      return current === 'approved'
        ? { allowed: true }
        : { allowed: false, reason: 'Resident approval is required before marking entry.' };
    case 'exited':
      return current === 'inside'
        ? { allowed: true }
        : { allowed: false, reason: 'Only visitors currently inside can be marked exited.' };
    default:
      return { allowed: false, reason: 'Invalid status transition.' };
  }
}

export function canFlatVoteInPoll(
  poll: PollRecord,
  flatId: string | null
): { allowed: boolean; reason?: string } {
  if (!flatId) {
    return { allowed: false, reason: 'Only residents assigned to a flat can vote.' };
  }
  if (poll.isClosed) {
    return { allowed: false, reason: 'This poll has been closed.' };
  }
  if (poll.votes.some((v) => v.flatId === flatId)) {
    return { allowed: false, reason: 'Your flat has already voted in this poll.' };
  }
  return { allowed: true };
}

export function computePollResults(poll: PollRecord, currentFlatId: string | null) {
  const totalVotes = poll.votes.length;
  const counts = new Map<string, number>();
  for (const vote of poll.votes) {
    counts.set(vote.optionId, (counts.get(vote.optionId) ?? 0) + 1);
  }
  const flatVote = currentFlatId
    ? poll.votes.find((v) => v.flatId === currentFlatId) ?? null
    : null;

  const options = [...poll.options]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((opt) => {
      const votes = counts.get(opt.id) ?? 0;
      const percentage = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
      return {
        optionId: opt.id,
        label: opt.label,
        votes,
        percentage,
      };
    });

  return {
    totalVotes,
    options,
    flatVoteOptionId: flatVote?.optionId ?? null,
  };
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeAdminDashboardStats(
  visitors: VisitorRecord[],
  complaints: ComplaintRecord[],
  referenceDate: Date = new Date()
) {
  const todayKey = toLocalDateKey(referenceDate);
  let visitorsToday = 0;
  let currentlyInside = 0;
  let pendingApproval = 0;

  for (const v of visitors) {
    if (toLocalDateKey(new Date(v.createdAt)) === todayKey) visitorsToday += 1;
    if (v.status === 'inside') currentlyInside += 1;
    if (v.status === 'pending') pendingApproval += 1;
  }

  const complaintsOpen = complaints.filter((c) => c.status === 'open').length;

  // Visitors per day (last 7 days)
  const visitorsPerDay: { date: string; label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(referenceDate);
    dt.setDate(referenceDate.getDate() - i);
    const key = toLocalDateKey(dt);
    const label = dt.toLocaleDateString('en-US', { weekday: 'short' });
    const count = visitors.filter((v) => toLocalDateKey(new Date(v.createdAt)) === key).length;
    visitorsPerDay.push({ date: key, label, count });
  }

  // Complaints by category
  const categories: ComplaintCategory[] = [
    'water',
    'electricity',
    'lift',
    'parking',
    'cleaning',
    'security',
    'other',
  ];
  const complaintsByCategory = categories.map((category) => ({
    category: category.charAt(0).toUpperCase() + category.slice(1),
    count: complaints.filter((c) => c.category === category).length,
  }));

  return {
    visitorsToday,
    currentlyInside,
    pendingApproval,
    complaintsOpen,
    visitorsPerDay,
    complaintsByCategory,
  };
}

export function filterVisitorLog(
  visitors: VisitorRecord[],
  filters: { date?: string; flatNumber?: string; status?: VisitorStatus | 'all' }
): VisitorRecord[] {
  const targetFlat = filters.flatNumber ? normalizeFlatNumber(filters.flatNumber) : '';
  return visitors.filter((v) => {
    if (filters.status && filters.status !== 'all' && v.status !== filters.status) return false;
    if (targetFlat && !normalizeFlatNumber(v.flatNumber).includes(targetFlat)) return false;
    if (filters.date && toLocalDateKey(new Date(v.createdAt)) !== filters.date) return false;
    return true;
  });
}
