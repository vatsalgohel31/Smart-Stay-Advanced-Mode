import { Router } from 'express';
import { createId, getDb, saveDb } from '../db/store';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import {
  emitComplaintUpdated,
  emitMessageDeleted,
  emitNoticeCreated,
  emitNoticeDeleted,
  emitPollUpdated,
  emitRegistrationUpdated,
} from '../socket';
import {
  computeAdminDashboardStats,
  filterVisitorLog,
  isValidPhone,
  normalizeFlatNumber,
  normalizePhone,
  toSafeUser,
  type VisitorStatus,
} from '../utils/gateRules';
import {
  complaintStatusSchema,
  createNoticeSchema,
  createPollSchema,
  flatSchema,
  registrationDecisionSchema,
  residentManageSchema,
} from '../validators/schemas';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/dashboard', (req, res) => {
  const db = getDb();
  const date = typeof req.query.date === 'string' ? req.query.date : undefined;
  const flat = typeof req.query.flat === 'string' ? req.query.flat : undefined;
  const status = typeof req.query.status === 'string' ? (req.query.status as VisitorStatus | 'all') : 'all';

  const visitorsSorted = [...db.visitors].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const stats = computeAdminDashboardStats(visitorsSorted, db.complaints);
  const visitorLog = filterVisitorLog(visitorsSorted, { date, flatNumber: flat, status });

  res.json({ stats, visitorLog });
});

adminRouter.get('/registrations', (_req, res) => {
  const requests = [...getDb().registrationRequests].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ requests });
});

adminRouter.patch(
  '/registrations/:id',
  validateBody(registrationDecisionSchema),
  (req: AuthRequest, res, next) => {
    const { decision } = req.body as { decision: 'approved' | 'rejected' };
    const db = getDb();
    const idx = db.registrationRequests.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      return next(new AppError(404, 'Registration request not found.'));
    }

    const reg = db.registrationRequests[idx];
    db.registrationRequests[idx] = {
      ...reg,
      status: decision,
      reviewedBy: req.user!.id,
      reviewedAt: new Date().toISOString(),
    };

    if (decision === 'approved') {
      const flat = db.flats.find(
        (f) => normalizeFlatNumber(f.flatNumber) === normalizeFlatNumber(reg.flatNumber)
      );
      if (!flat) {
        return next(new AppError(404, `Flat ${reg.flatNumber} no longer exists.`));
      }
      const cleanPhone = normalizePhone(reg.phone);
      const existing = db.users.find(
        (u) => u.role === 'resident' && normalizePhone(u.phone ?? '') === cleanPhone
      );
      if (existing) {
        existing.isApproved = true;
        existing.flatId = flat.id;
        existing.flatNumber = flat.flatNumber;
        existing.fullName = reg.fullName;
      } else {
        db.users.push({
          id: createId('user-res'),
          fullName: reg.fullName,
          role: 'resident',
          email: null,
          passwordHash: null,
          guardId: null,
          pinHash: null,
          phone: cleanPhone,
          flatId: flat.id,
          flatNumber: flat.flatNumber,
          isApproved: true,
          refreshTokenHash: null,
          createdAt: new Date().toISOString(),
        });
      }
    }

    saveDb(db);
    emitRegistrationUpdated(db.registrationRequests[idx]);
    res.json({ request: db.registrationRequests[idx] });
  }
);

// Flats management
adminRouter.get('/flats', (_req, res) => {
  const flats = [...getDb().flats].sort((a, b) => a.flatNumber.localeCompare(b.flatNumber));
  res.json({ flats });
});

adminRouter.post('/flats', validateBody(flatSchema), (req, res, next) => {
  const { flatNumber, wing, floor } = req.body as {
    flatNumber: string;
    wing: string;
    floor: number;
  };
  const db = getDb();
  const cleanFlat = normalizeFlatNumber(flatNumber);
  if (db.flats.some((f) => normalizeFlatNumber(f.flatNumber) === cleanFlat)) {
    return next(new AppError(409, `Flat ${cleanFlat} already exists.`));
  }
  const flat = {
    id: createId('flat'),
    flatNumber: cleanFlat,
    wing: wing.trim().toUpperCase(),
    floor,
    createdAt: new Date().toISOString(),
  };
  db.flats.push(flat);
  saveDb(db);
  res.status(201).json({ flat });
});

adminRouter.patch('/flats/:id', validateBody(flatSchema), (req, res, next) => {
  const { flatNumber, wing, floor } = req.body as {
    flatNumber: string;
    wing: string;
    floor: number;
  };
  const db = getDb();
  const idx = db.flats.findIndex((f) => f.id === req.params.id);
  if (idx === -1) return next(new AppError(404, 'Flat not found.'));

  const cleanFlat = normalizeFlatNumber(flatNumber);
  if (db.flats.some((f) => f.id !== req.params.id && normalizeFlatNumber(f.flatNumber) === cleanFlat)) {
    return next(new AppError(409, `Flat ${cleanFlat} already exists.`));
  }

  db.flats[idx] = {
    ...db.flats[idx],
    flatNumber: cleanFlat,
    wing: wing.trim().toUpperCase(),
    floor,
  };
  db.users = db.users.map((u) =>
    u.flatId === req.params.id ? { ...u, flatNumber: cleanFlat } : u
  );
  saveDb(db);
  res.json({ flat: db.flats[idx] });
});

adminRouter.delete('/flats/:id', (req, res, next) => {
  const db = getDb();
  if (!db.flats.some((f) => f.id === req.params.id)) {
    return next(new AppError(404, 'Flat not found.'));
  }
  db.flats = db.flats.filter((f) => f.id !== req.params.id);
  db.users = db.users.map((u) =>
    u.flatId === req.params.id ? { ...u, flatId: null, flatNumber: null } : u
  );
  saveDb(db);
  res.json({ deletedId: req.params.id });
});

// Residents management
adminRouter.get('/residents', (_req, res) => {
  const residents = getDb()
    .users.filter((u) => u.role === 'resident')
    .map(toSafeUser)
    .sort((a, b) => (a.flatNumber ?? '').localeCompare(b.flatNumber ?? ''));
  res.json({ residents });
});

adminRouter.post('/residents', validateBody(residentManageSchema), (req, res, next) => {
  const { fullName, flatNumber, phone, isApproved } = req.body as {
    fullName: string;
    flatNumber: string;
    phone: string;
    isApproved: boolean;
  };
  if (!isValidPhone(phone)) return next(new AppError(400, 'Enter a valid 10-digit phone number.'));

  const db = getDb();
  const cleanFlat = normalizeFlatNumber(flatNumber);
  const flat = db.flats.find((f) => normalizeFlatNumber(f.flatNumber) === cleanFlat);
  if (!flat) return next(new AppError(404, `Flat ${cleanFlat} does not exist.`));

  const cleanPhone = normalizePhone(phone);
  if (db.users.some((u) => u.role === 'resident' && normalizePhone(u.phone ?? '') === cleanPhone)) {
    return next(new AppError(409, 'A resident with this phone number already exists.'));
  }

  const user = {
    id: createId('user-res'),
    fullName: fullName.trim(),
    role: 'resident' as const,
    email: null,
    passwordHash: null,
    guardId: null,
    pinHash: null,
    phone: cleanPhone,
    flatId: flat.id,
    flatNumber: flat.flatNumber,
    isApproved,
    refreshTokenHash: null,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  saveDb(db);
  res.status(201).json({ resident: toSafeUser(user) });
});

adminRouter.patch('/residents/:id', validateBody(residentManageSchema), (req, res, next) => {
  const { fullName, flatNumber, phone, isApproved } = req.body as {
    fullName: string;
    flatNumber: string;
    phone: string;
    isApproved: boolean;
  };
  if (!isValidPhone(phone)) return next(new AppError(400, 'Enter a valid 10-digit phone number.'));

  const db = getDb();
  const idx = db.users.findIndex((u) => u.id === req.params.id && u.role === 'resident');
  if (idx === -1) return next(new AppError(404, 'Resident not found.'));

  const cleanFlat = normalizeFlatNumber(flatNumber);
  const flat = db.flats.find((f) => normalizeFlatNumber(f.flatNumber) === cleanFlat);
  if (!flat) return next(new AppError(404, `Flat ${cleanFlat} does not exist.`));

  db.users[idx] = {
    ...db.users[idx],
    fullName: fullName.trim(),
    flatId: flat.id,
    flatNumber: flat.flatNumber,
    phone: normalizePhone(phone),
    isApproved,
  };
  saveDb(db);
  res.json({ resident: toSafeUser(db.users[idx]) });
});

adminRouter.delete('/residents/:id', (req, res, next) => {
  const db = getDb();
  if (!db.users.some((u) => u.id === req.params.id && u.role === 'resident')) {
    return next(new AppError(404, 'Resident not found.'));
  }
  db.users = db.users.filter((u) => u.id !== req.params.id);
  saveDb(db);
  res.json({ deletedId: req.params.id });
});

// Notices & Messages moderation
adminRouter.get('/community', (_req, res) => {
  const db = getDb();
  const notices = [...db.notices].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const messages = [...db.messages].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ notices, messages });
});

adminRouter.post('/notices', validateBody(createNoticeSchema), (req: AuthRequest, res) => {
  const { title, body } = req.body as { title: string; body: string };
  const db = getDb();
  const notice = {
    id: createId('notice'),
    title: title.trim(),
    body: body.trim(),
    authorId: req.user!.id,
    authorName: req.user!.fullName,
    createdAt: new Date().toISOString(),
  };
  db.notices.unshift(notice);
  saveDb(db);
  emitNoticeCreated(notice);
  res.status(201).json({ notice });
});

adminRouter.delete('/notices/:id', (req, res, next) => {
  const db = getDb();
  if (!db.notices.some((n) => n.id === req.params.id)) {
    return next(new AppError(404, 'Notice not found.'));
  }
  db.notices = db.notices.filter((n) => n.id !== req.params.id);
  saveDb(db);
  emitNoticeDeleted(req.params.id);
  res.json({ deletedId: req.params.id });
});

adminRouter.delete('/messages/:id', (req, res, next) => {
  const db = getDb();
  if (!db.messages.some((m) => m.id === req.params.id)) {
    return next(new AppError(404, 'Message not found.'));
  }
  db.messages = db.messages.filter((m) => m.id !== req.params.id);
  saveDb(db);
  emitMessageDeleted(req.params.id);
  res.json({ deletedId: req.params.id });
});

// Polls management
adminRouter.get('/polls', (_req, res) => {
  const polls = [...getDb().polls].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ polls });
});

adminRouter.post('/polls', validateBody(createPollSchema), (req: AuthRequest, res) => {
  const { question, options } = req.body as { question: string; options: string[] };
  const db = getDb();
  const pollId = createId('poll');
  const poll = {
    id: pollId,
    question: question.trim(),
    isClosed: false,
    createdBy: req.user!.id,
    createdAt: new Date().toISOString(),
    closedAt: null,
    options: options.map((label, idx) => ({
      id: createId('opt'),
      pollId,
      label: label.trim(),
      sortOrder: idx,
    })),
    votes: [],
  };
  db.polls.unshift(poll);
  saveDb(db);
  emitPollUpdated('poll:created', poll);
  res.status(201).json({ poll });
});

adminRouter.patch('/polls/:id/close', (req, res, next) => {
  const db = getDb();
  const idx = db.polls.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return next(new AppError(404, 'Poll not found.'));
  db.polls[idx] = {
    ...db.polls[idx],
    isClosed: true,
    closedAt: new Date().toISOString(),
  };
  saveDb(db);
  emitPollUpdated('poll:closed', db.polls[idx]);
  res.json({ poll: db.polls[idx] });
});

// Complaints management
adminRouter.get('/complaints', (_req, res) => {
  const complaints = [...getDb().complaints].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ complaints });
});

adminRouter.patch('/complaints/:id', validateBody(complaintStatusSchema), (req, res, next) => {
  const { status } = req.body as { status: 'open' | 'resolved' };
  const db = getDb();
  const idx = db.complaints.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return next(new AppError(404, 'Complaint not found.'));

  db.complaints[idx] = {
    ...db.complaints[idx],
    status,
    resolvedAt: status === 'resolved' ? new Date().toISOString() : null,
  };
  saveDb(db);
  emitComplaintUpdated('complaint:updated', db.complaints[idx]);
  res.json({ complaint: db.complaints[idx] });
});
