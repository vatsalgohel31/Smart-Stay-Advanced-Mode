import { Router } from 'express';
import { createId, getDb, saveDb } from '../db/store';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { emitVisitorRequest, emitVisitorUpdated } from '../socket';
import {
  canTransitionVisitorStatus,
  isValidPhone,
  normalizeFlatNumber,
  normalizePhone,
  validatePreapprovalCode,
} from '../utils/gateRules';
import {
  guardStatusUpdateSchema,
  verifyCodeSchema,
  walkinRequestSchema,
} from '../validators/schemas';

export const guardRouter = Router();

guardRouter.use(requireAuth, requireRole('guard', 'admin'));

guardRouter.get('/visitors', (_req, res) => {
  const db = getDb();
  const visitors = [...db.visitors].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const flats = [...db.flats].sort((a, b) => a.flatNumber.localeCompare(b.flatNumber));
  res.json({ visitors, flats });
});

guardRouter.post('/verify-code', validateBody(verifyCodeSchema), (req, res, next) => {
  const { code } = req.body as { code: string };
  const db = getDb();
  const check = validatePreapprovalCode(db.visitors, code, new Date());
  if (!check.ok || !check.visitor) {
    return next(new AppError(400, check.error ?? 'Invalid 6-digit pass code.'));
  }

  const nowIso = new Date().toISOString();
  const idx = db.visitors.findIndex((v) => v.id === check.visitor!.id);
  db.visitors[idx] = {
    ...db.visitors[idx],
    status: 'inside',
    codeUsedAt: nowIso,
    enteredAt: nowIso,
  };
  saveDb(db);
  emitVisitorUpdated(db.visitors[idx]);

  res.json({ visitor: db.visitors[idx] });
});

guardRouter.post('/walkin', validateBody(walkinRequestSchema), (req: AuthRequest, res, next) => {
  const { guestName, guestPhone, flatNumber, purpose } = req.body as {
    guestName: string;
    guestPhone: string;
    flatNumber: string;
    purpose: string;
  };
  if (!isValidPhone(guestPhone)) {
    return next(new AppError(400, 'Enter a valid 10-digit guest phone number.'));
  }

  const db = getDb();
  const cleanFlat = normalizeFlatNumber(flatNumber);
  const flat = db.flats.find((f) => normalizeFlatNumber(f.flatNumber) === cleanFlat);
  if (!flat) {
    return next(new AppError(404, `Flat ${cleanFlat} was not found in the society directory.`));
  }

  const visitor = {
    id: createId('vis'),
    guestName: guestName.trim(),
    guestPhone: normalizePhone(guestPhone),
    flatId: flat.id,
    flatNumber: flat.flatNumber,
    purpose: purpose.trim(),
    entryType: 'walkin' as const,
    preapprovalCode: null,
    codeExpiresAt: null,
    codeUsedAt: null,
    status: 'pending' as const,
    createdBy: req.user!.id,
    approvedBy: null,
    enteredAt: null,
    exitedAt: null,
    createdAt: new Date().toISOString(),
  };

  db.visitors.unshift(visitor);
  saveDb(db);
  emitVisitorRequest(visitor);

  res.status(201).json({ visitor });
});

guardRouter.patch(
  '/visitors/:id/status',
  validateBody(guardStatusUpdateSchema),
  (req, res, next) => {
    const { status } = req.body as { status: 'inside' | 'exited' };
    const db = getDb();
    const idx = db.visitors.findIndex((v) => v.id === req.params.id);
    if (idx === -1) {
      return next(new AppError(404, 'Visitor record not found.'));
    }

    const current = db.visitors[idx];
    const check = canTransitionVisitorStatus(current.status, status);
    if (!check.allowed) {
      return next(new AppError(400, check.reason ?? 'Status transition not allowed.'));
    }

    const nowIso = new Date().toISOString();
    db.visitors[idx] = {
      ...current,
      status,
      enteredAt: status === 'inside' ? nowIso : current.enteredAt,
      exitedAt: status === 'exited' ? nowIso : current.exitedAt,
    };
    saveDb(db);
    emitVisitorUpdated(db.visitors[idx]);

    res.json({ visitor: db.visitors[idx] });
  }
);
