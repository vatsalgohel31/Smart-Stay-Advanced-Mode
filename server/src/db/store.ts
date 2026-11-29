import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type {
  ComplaintRecord,
  FlatRecord,
  MessageRecord,
  NoticeRecord,
  PollRecord,
  RegistrationRequestRecord,
  UserRecord,
  VisitorRecord,
} from '../utils/gateRules';

export interface GatehouseDb {
  flats: FlatRecord[];
  users: UserRecord[];
  registrationRequests: RegistrationRequestRecord[];
  visitors: VisitorRecord[];
  notices: NoticeRecord[];
  messages: MessageRecord[];
  polls: PollRecord[];
  complaints: ComplaintRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'gatehouse.json');

function makeSeedData(): GatehouseDb {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000).toISOString();

  const adminHash = bcrypt.hashSync('admin123', 10);
  const guardPinHash = bcrypt.hashSync('4321', 10);

  const flats: FlatRecord[] = [
    { id: 'flat-a101', flatNumber: 'A-101', wing: 'A', floor: 1, createdAt: daysAgo(10) },
    { id: 'flat-a102', flatNumber: 'A-102', wing: 'A', floor: 1, createdAt: daysAgo(10) },
    { id: 'flat-b201', flatNumber: 'B-201', wing: 'B', floor: 2, createdAt: daysAgo(10) },
    { id: 'flat-b202', flatNumber: 'B-202', wing: 'B', floor: 2, createdAt: daysAgo(10) },
    { id: 'flat-c301', flatNumber: 'C-301', wing: 'C', floor: 3, createdAt: daysAgo(10) },
  ];

  const users: UserRecord[] = [
    {
      id: 'user-admin-1',
      fullName: 'Priya Menon',
      role: 'admin',
      email: 'admin@smartstay.app',
      passwordHash: adminHash,
      guardId: null,
      pinHash: null,
      phone: '9800000002',
      flatId: null,
      flatNumber: null,
      isApproved: true,
      refreshTokenHash: null,
      createdAt: daysAgo(10),
    },
    {
      id: 'user-guard-1',
      fullName: 'Rajesh Verma',
      role: 'guard',
      email: null,
      passwordHash: null,
      guardId: 'GRD-01',
      pinHash: guardPinHash,
      phone: '9800000001',
      flatId: null,
      flatNumber: null,
      isApproved: true,
      refreshTokenHash: null,
      createdAt: daysAgo(10),
    },
    {
      id: 'user-res-1',
      fullName: 'Ananya Sharma',
      role: 'resident',
      email: null,
      passwordHash: null,
      guardId: null,
      pinHash: null,
      phone: '9876543210',
      flatId: 'flat-a101',
      flatNumber: 'A-101',
      isApproved: true,
      refreshTokenHash: null,
      createdAt: daysAgo(9),
    },
    {
      id: 'user-res-2',
      fullName: 'Vikram Rao',
      role: 'resident',
      email: null,
      passwordHash: null,
      guardId: null,
      pinHash: null,
      phone: '9811122233',
      flatId: 'flat-b201',
      flatNumber: 'B-201',
      isApproved: true,
      refreshTokenHash: null,
      createdAt: daysAgo(9),
    },
  ];

  const registrationRequests: RegistrationRequestRecord[] = [
    {
      id: 'reg-1',
      fullName: 'Rohan Kulkarni',
      flatNumber: 'A-102',
      phone: '9822001122',
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      createdAt: hoursAgo(3),
    },
  ];

  const visitors: VisitorRecord[] = [
    {
      id: 'vis-1',
      guestName: 'Meera Nair',
      guestPhone: '9845012345',
      flatId: 'flat-a101',
      flatNumber: 'A-101',
      purpose: 'Family visit',
      entryType: 'code',
      preapprovalCode: '482910',
      codeExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      codeUsedAt: null,
      status: 'approved',
      createdBy: 'user-res-1',
      approvedBy: 'user-res-1',
      enteredAt: null,
      exitedAt: null,
      createdAt: hoursAgo(2),
    },
    {
      id: 'vis-2',
      guestName: 'BlueDart Courier',
      guestPhone: '9810098100',
      flatId: 'flat-a101',
      flatNumber: 'A-101',
      purpose: 'Parcel delivery',
      entryType: 'walkin',
      preapprovalCode: null,
      codeExpiresAt: null,
      codeUsedAt: null,
      status: 'pending',
      createdBy: 'user-guard-1',
      approvedBy: null,
      enteredAt: null,
      exitedAt: null,
      createdAt: hoursAgo(1),
    },
    {
      id: 'vis-3',
      guestName: 'Suresh Kumar',
      guestPhone: '9765432109',
      flatId: 'flat-b201',
      flatNumber: 'B-201',
      purpose: 'Plumbing maintenance',
      entryType: 'walkin',
      preapprovalCode: null,
      codeExpiresAt: null,
      codeUsedAt: null,
      status: 'inside',
      createdBy: 'user-guard-1',
      approvedBy: 'user-res-2',
      enteredAt: hoursAgo(1),
      exitedAt: null,
      createdAt: hoursAgo(2),
    },
    {
      id: 'vis-4',
      guestName: 'Karan Delivery',
      guestPhone: '9911223344',
      flatId: 'flat-a102',
      flatNumber: 'A-102',
      purpose: 'Grocery delivery',
      entryType: 'walkin',
      preapprovalCode: null,
      codeExpiresAt: null,
      codeUsedAt: null,
      status: 'exited',
      createdBy: 'user-guard-1',
      approvedBy: null,
      enteredAt: daysAgo(1),
      exitedAt: daysAgo(1),
      createdAt: daysAgo(1),
    },
    {
      id: 'vis-5',
      guestName: 'UrbanCo Electrician',
      guestPhone: '9871100220',
      flatId: 'flat-c301',
      flatNumber: 'C-301',
      purpose: 'AC repair',
      entryType: 'walkin',
      preapprovalCode: null,
      codeExpiresAt: null,
      codeUsedAt: null,
      status: 'exited',
      createdBy: 'user-guard-1',
      approvedBy: null,
      enteredAt: daysAgo(2),
      exitedAt: daysAgo(2),
      createdAt: daysAgo(2),
    },
    {
      id: 'vis-6',
      guestName: 'Asha Menon',
      guestPhone: '9840098400',
      flatId: 'flat-b201',
      flatNumber: 'B-201',
      purpose: 'Guest visit',
      entryType: 'code',
      preapprovalCode: '119922',
      codeExpiresAt: daysAgo(2),
      codeUsedAt: daysAgo(3),
      status: 'exited',
      createdBy: 'user-res-2',
      approvedBy: 'user-res-2',
      enteredAt: daysAgo(3),
      exitedAt: daysAgo(3),
      createdAt: daysAgo(3),
    },
  ];

  const notices: NoticeRecord[] = [
    {
      id: 'notice-1',
      title: 'Annual Water Tank Cleaning Schedule',
      body: 'Overhead tank cleaning for Wing A and Wing B will run this Sunday from 10:00 AM to 1:00 PM.',
      authorId: 'user-admin-1',
      authorName: 'Priya Menon',
      createdAt: daysAgo(1),
    },
    {
      id: 'notice-2',
      title: 'EV Charging Bay Poll Now Open',
      body: 'Cast one vote per flat in the Polls tab regarding basement EV charging bays before Friday.',
      authorId: 'user-admin-1',
      authorName: 'Priya Menon',
      createdAt: hoursAgo(4),
    },
  ];

  const messages: MessageRecord[] = [
    {
      id: 'msg-1',
      senderId: 'user-res-2',
      senderName: 'Vikram Rao',
      flatNumber: 'B-201',
      body: 'Found car keys near Wing B lobby bench; deposited at the main security gate.',
      createdAt: hoursAgo(3),
    },
    {
      id: 'msg-2',
      senderId: 'user-res-1',
      senderName: 'Ananya Sharma',
      flatNumber: 'A-101',
      body: 'Thanks Vikram! Reminder that badminton court floodlights shut off at 10 PM.',
      createdAt: hoursAgo(1),
    },
  ];

  const polls: PollRecord[] = [
    {
      id: 'poll-1',
      question: 'Install shared EV charging bays in Basement Level 1?',
      isClosed: false,
      createdBy: 'user-admin-1',
      createdAt: daysAgo(1),
      closedAt: null,
      options: [
        { id: 'opt-1', pollId: 'poll-1', label: 'Yes, approve 4 charging bays', sortOrder: 0 },
        { id: 'opt-2', pollId: 'poll-1', label: 'Yes, start with 2-bay pilot', sortOrder: 1 },
        { id: 'opt-3', pollId: 'poll-1', label: 'No, defer to next AGM', sortOrder: 2 },
      ],
      votes: [
        {
          id: 'vote-1',
          pollId: 'poll-1',
          optionId: 'opt-1',
          flatId: 'flat-b201',
          voterId: 'user-res-2',
          createdAt: hoursAgo(5),
        },
      ],
    },
  ];

  const complaints: ComplaintRecord[] = [
    {
      id: 'comp-1',
      flatId: 'flat-a101',
      flatNumber: 'A-101',
      residentId: 'user-res-1',
      residentName: 'Ananya Sharma',
      category: 'water',
      title: 'Low pressure in kitchen tap',
      description: 'Noticeable drop in water pressure between 7 AM and 9 AM.',
      status: 'open',
      resolvedAt: null,
      createdAt: hoursAgo(4),
    },
    {
      id: 'comp-2',
      flatId: 'flat-b201',
      flatNumber: 'B-201',
      residentId: 'user-res-2',
      residentName: 'Vikram Rao',
      category: 'lift',
      title: 'Service lift light flickering',
      description: 'Ceiling LED panel in Wing B service lift flickers.',
      status: 'resolved',
      resolvedAt: hoursAgo(1),
      createdAt: daysAgo(1),
    },
    {
      id: 'comp-3',
      flatId: 'flat-a101',
      flatNumber: 'A-101',
      residentId: 'user-res-1',
      residentName: 'Ananya Sharma',
      category: 'parking',
      title: 'Visitor bay signage faded',
      description: 'Slot V3 sign near Wing A ramp needs repainting.',
      status: 'open',
      resolvedAt: null,
      createdAt: daysAgo(2),
    },
  ];

  return {
    flats,
    users,
    registrationRequests,
    visitors,
    notices,
    messages,
    polls,
    complaints,
  };
}

let memoryCache: GatehouseDb | null = null;

export function getDb(): GatehouseDb {
  if (memoryCache) return memoryCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const seed = makeSeedData();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    memoryCache = seed;
    return memoryCache;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    memoryCache = JSON.parse(raw) as GatehouseDb;
    return memoryCache;
  } catch {
    const seed = makeSeedData();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    memoryCache = seed;
    return memoryCache;
  }
}

export function saveDb(db: GatehouseDb): void {
  memoryCache = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export function resetDbForTest(): GatehouseDb {
  const seed = makeSeedData();
  saveDb(seed);
  return seed;
}

export function createId(prefix: string): string {
  return `${prefix}-${cryptoRandom()}`;
}

function cryptoRandom(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
