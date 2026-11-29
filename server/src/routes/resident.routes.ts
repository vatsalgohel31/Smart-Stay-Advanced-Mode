import { Router } from 'express';
import { createId, getDb, saveDb } from '../db/store';
import {
  requireAuth,
  requireResidentFlatAccess,
  requireRole,
  type AuthRequest,
} from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import {
  emitComplaintUpdated,
  emitMessageCreated,
  emitMessageDeleted,
  emitPollUpdated,
  emitVisitorUpdated,
} from '../socket';
import {
  canFlatVoteInPoll,
  canTransitionVisitorStatus,
  computeExpiryIso,
  generateSixDigitCode,
  isValidPhone,
  normalizePhone,
} from '../utils/gateRules';
import {
  createComplaintSchema,
  createMessageSchema,
  preapproveGuestSchema,
  visitorDecisionSchema,
  votePollSchema,
} from '../validators/schemas';

export const residentRouter = Router();

residentRouter.use(requireAuth, requireRole('resident'), requireResidentFlatAccess);

// Strictly returns ONLY the authenticated resident's flat visitors
residentRouter.get('/visitors', (req: AuthRequest, res) => {
  const db = getDb();
  const visitors = db.visitors
    .filter((v) => v.flatId === req.user!.flatId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ visitors });
});

residentRouter.patch(
  '/visitors/:id',
  validateBody(visitorDecisionSchema),
  (req: AuthRequest, res, next) => {
    const { status } = req.body as { status: 'approved' | 'denied' };
    const db = getDb();
    const idx = db.visitors.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      return next(new AppError(404, 'Visitor request not found.'));
    }
    const current = db.visitors[idx];
    if (current.flatId !== req.user!.flatId) {
      return next(new AppError(403, 'Residents can only manage visitors for their own flat.'));
    }

    const check = canTransitionVisitorStatus(current.status, status);
    if (!check.allowed) {
      return next(new AppError(400, check.reason ?? 'Invalid status transition.'));
    }

    db.visitors[idx] = {
      ...current,
      status,
      approvedBy: req.user!.id,
    };
    saveDb(db);
    emitVisitorUpdated(db.visitors[idx]);

    res.json({ visitor: db.visitors[idx] });
  }
);

residentRouter.post(
  '/visitors/preapprove',
  validateBody(preapproveGuestSchema),
  (req: AuthRequest, res, next) => {
    const { guestName, guestPhone, purpose } = req.body as {
      guestName: string;
      guestPhone: string;
      purpose: string;
    };
    if (guestPhone.trim() && !isValidPhone(guestPhone)) {
      return next(new AppError(400, 'Enter a valid 10-digit guest phone number.'));
    }

    const db = getDb();
    const activeCodes = new Set(
      db.visitors
        .filter((v) => v.preapprovalCode && v.codeUsedAt === null)
        .map((v) => v.preapprovalCode as string)
    );
    const code = generateSixDigitCode(activeCodes);

    const visitor = {
      id: createId('vis'),
      guestName: guestName.trim(),
      guestPhone: normalizePhone(guestPhone),
      flatId: req.user!.flatId!,
      flatNumber: req.user!.flatNumber!,
      purpose: purpose.trim(),
      entryType: 'code' as const,
      preapprovalCode: code,
      codeExpiresAt: computeExpiryIso(new Date(), 24),
      codeUsedAt: null,
      status: 'approved' as const,
      createdBy: req.user!.id,
      approvedBy: req.user!.id,
      enteredAt: null,
      exitedAt: null,
      createdAt: new Date().toISOString(),
    };

    db.visitors.unshift(visitor);
    saveDb(db);
    emitVisitorUpdated(visitor);

    res.status(201).json({ visitor });
  }
);

residentRouter.get('/community', (_req, res) => {
  const db = getDb();
  const notices = [...db.notices].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const messages = [...db.messages].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ notices, messages });
});

residentRouter.post(
  '/messages',
  validateBody(createMessageSchema),
  (req: AuthRequest, res) => {
    const { body } = req.body as { body: string };
    const db = getDb();
    const msg = {
      id: createId('msg'),
      senderId: req.user!.id,
      senderName: req.user!.fullName,
      flatNumber: req.user!.flatNumber ?? '',
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };
    db.messages.unshift(msg);
    saveDb(db);
    emitMessageCreated(msg);

    res.status(201).json({ message: msg });
  }
);

residentRouter.delete('/messages/:id', (req: AuthRequest, res, next) => {
  const db = getDb();
  const msg = db.messages.find((m) => m.id === req.params.id);
  if (!msg) {
    return next(new AppError(404, 'Message not found.'));
  }
  if (msg.senderId !== req.user!.id) {
    return next(new AppError(403, 'You can only delete your own messages.'));
  }
  db.messages = db.messages.filter((m) => m.id !== msg.id);
  saveDb(db);
  emitMessageDeleted(msg.id);

  res.json({ deletedId: msg.id });
});

residentRouter.get('/polls', (_req, res) => {
  const db = getDb();
  const polls = [...db.polls].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json({ polls });
});

residentRouter.post(
  '/polls/:id/vote',
  validateBody(votePollSchema),
  (req: AuthRequest, res, next) => {
    const { optionId } = req.body as { optionId: string };
    const db = getDb();
    const idx = db.polls.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return next(new AppError(404, 'Poll not found.'));
    }

    const poll = db.polls[idx];
    const check = canFlatVoteInPoll(poll, req.user!.flatId);
    if (!check.allowed) {
      return next(new AppError(400, check.reason ?? 'Cannot vote in this poll.'));
    }

    if (!poll.options.some((o) => o.id === optionId)) {
      return next(new AppError(400, 'Selected option does not belong to this poll.'));
    }

    poll.votes.push({
      id: createId('vote'),
      pollId: poll.id,
      optionId,
      flatId: req.user!.flatId!,
      voterId: req.user!.id,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    emitPollUpdated('poll:voted', poll);

    res.json({ poll });
  }
);

// Strictly returns ONLY the authenticated resident's flat complaints
residentRouter.get('/complaints', (req: AuthRequest, res) => {
  const db = getDb();
  const complaints = db.complaints
    .filter((c) => c.flatId === req.user!.flatId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ complaints });
});

residentRouter.post(
  '/complaints',
  validateBody(createComplaintSchema),
  (req: AuthRequest, res) => {
    const { category, title, description } = req.body as {
      category: 'water' | 'electricity' | 'lift' | 'parking' | 'cleaning' | 'security' | 'other';
      title: string;
      description: string;
    };
    const db = getDb();
    const complaint = {
      id: createId('comp'),
      flatId: req.user!.flatId!,
      flatNumber: req.user!.flatNumber!,
      residentId: req.user!.id,
      residentName: req.user!.fullName,
      category,
      title: title.trim(),
      description: description.trim(),
      status: 'open' as const,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.complaints.unshift(complaint);
    saveDb(db);
    emitComplaintUpdated('complaint:created', complaint);

    res.status(201).json({ complaint });
  }
);
