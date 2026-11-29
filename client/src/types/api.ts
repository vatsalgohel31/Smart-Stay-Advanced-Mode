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

export interface FlatRecord {
  id: string;
  flatNumber: string;
  wing: string;
  floor: number;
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

export interface AdminDashboardStats {
  visitorsToday: number;
  currentlyInside: number;
  pendingApproval: number;
  complaintsOpen: number;
  visitorsPerDay: { date: string; label: string; count: number }[];
  complaintsByCategory: { category: string; count: number }[];
}
