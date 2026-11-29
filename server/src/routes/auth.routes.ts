import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { createId, getDb, saveDb } from '../db/store';
import {
  clearAuthCookies,
  hashToken,
  REFRESH_COOKIE,
  requireAuth,
  requireRole,
  setAuthCookies,
  signTokens,
  type AuthRequest,
} from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { emitRegistrationUpdated } from '../socket';
import {
  isValidPhone,
  normalizeFlatNumber,
  normalizePhone,
  toSafeUser,
} from '../utils/gateRules';
import {
  adminLoginSchema,
  adminSettingsSchema,
  guardLoginSchema,
  registerResidentSchema,
  residentSendOtpSchema,
  residentVerifyOtpSchema,
} from '../validators/schemas';

export const authRouter = Router();

authRouter.get('/flats', (_req, res) => {
  const flats = [...getDb().flats].sort((a, b) => a.flatNumber.localeCompare(b.flatNumber));
  res.json({ flats });
});

authRouter.post('/register', validateBody(registerResidentSchema), (req, res, next) => {
  const { fullName, flatNumber, phone } = req.body as {
    fullName: string;
    flatNumber: string;
    phone: string;
  };
  if (!isValidPhone(phone)) {
    return next(new AppError(400, 'Enter a valid 10-digit phone number.'));
  }

  const db = getDb();
  const cleanFlat = normalizeFlatNumber(flatNumber);
  const cleanPhone = normalizePhone(phone);

  const flat = db.flats.find((f) => normalizeFlatNumber(f.flatNumber) === cleanFlat);
  if (!flat) {
    return next(new AppError(404, `Flat ${cleanFlat} is not listed in the society directory.`));
  }

  const alreadyApproved = db.users.find(
    (u) =>
      u.role === 'resident' &&
      u.isApproved &&
      normalizeFlatNumber(u.flatNumber ?? '') === cleanFlat &&
      normalizePhone(u.phone ?? '') === cleanPhone
  );
  if (alreadyApproved) {
    return next(new AppError(409, 'You are already approved for this flat. Please sign in.'));
  }

  const pendingDup = db.registrationRequests.find(
    (r) =>
      r.status === 'pending' &&
      normalizeFlatNumber(r.flatNumber) === cleanFlat &&
      normalizePhone(r.phone) === cleanPhone
  );
  if (pendingDup) {
    return next(new AppError(409, 'A registration request for this flat and phone is already pending Admin review.'));
  }

  const created = {
    id: createId('reg'),
    fullName: fullName.trim(),
    flatNumber: flat.flatNumber,
    phone: cleanPhone,
    status: 'pending' as const,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date().toISOString(),
  };

  db.registrationRequests.unshift(created);
  saveDb(db);
  emitRegistrationUpdated(created);

  res.status(201).json({
    request: created,
    message: 'Registration request sent to Admin. Sign-in activates after approval.',
  });
});

authRouter.post('/resident/send-otp', validateBody(residentSendOtpSchema), (req, res, next) => {
  const { flatNumber, phone } = req.body as { flatNumber: string; phone: string };
  if (!isValidPhone(phone)) {
    return next(new AppError(400, 'Enter a valid 10-digit phone number.'));
  }

  const db = getDb();
  const cleanFlat = normalizeFlatNumber(flatNumber);
  const cleanPhone = normalizePhone(phone);

  const pending = db.registrationRequests.find(
    (r) =>
      r.status === 'pending' &&
      normalizeFlatNumber(r.flatNumber) === cleanFlat &&
      normalizePhone(r.phone) === cleanPhone
  );
  if (pending) {
    return next(new AppError(403, 'Your registration request is still pending Admin approval.'));
  }

  const rejected = db.registrationRequests.find(
    (r) =>
      r.status === 'rejected' &&
      normalizeFlatNumber(r.flatNumber) === cleanFlat &&
      normalizePhone(r.phone) === cleanPhone
  );

  const resident = db.users.find(
    (u) =>
      u.role === 'resident' &&
      normalizeFlatNumber(u.flatNumber ?? '') === cleanFlat &&
      normalizePhone(u.phone ?? '') === cleanPhone
  );

  if (!resident) {
    if (rejected) {
      return next(new AppError(403, 'Your registration request was rejected by the Admin.'));
    }
    return next(new AppError(404, 'No resident found for this flat and phone. Register first.'));
  }

  if (!resident.isApproved) {
    return next(new AppError(403, 'Resident account is awaiting Admin approval.'));
  }

  res.json({
    sent: true,
    provider: env.otpProvider,
    devHint: env.otpProvider === 'mock' ? env.devOtpCode : undefined,
    message:
      env.otpProvider === 'mock'
        ? `OTP sent to ${cleanPhone} (use ${env.devOtpCode} in dev mode).`
        : `OTP sent to ${cleanPhone}.`,
  });
});

authRouter.post('/resident/verify-otp', validateBody(residentVerifyOtpSchema), (req, res, next) => {
  const { flatNumber, phone, otp } = req.body as {
    flatNumber: string;
    phone: string;
    otp: string;
  };
  const db = getDb();
  const cleanFlat = normalizeFlatNumber(flatNumber);
  const cleanPhone = normalizePhone(phone);

  const resident = db.users.find(
    (u) =>
      u.role === 'resident' &&
      u.isApproved &&
      normalizeFlatNumber(u.flatNumber ?? '') === cleanFlat &&
      normalizePhone(u.phone ?? '') === cleanPhone
  );
  if (!resident) {
    return next(new AppError(403, 'Approved resident account not found.'));
  }

  if (otp.trim() !== env.devOtpCode) {
    return next(new AppError(401, 'Invalid OTP code.'));
  }

  const tokens = signTokens(resident);
  resident.refreshTokenHash = hashToken(tokens.refreshToken);
  saveDb(db);
  setAuthCookies(req, res, tokens.accessToken, tokens.refreshToken);

  res.json({ user: toSafeUser(resident) });
});

authRouter.post('/login/admin', validateBody(adminLoginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const db = getDb();
    const admin = db.users.find(
      (u) => u.role === 'admin' && u.email?.toLowerCase() === email.trim().toLowerCase()
    );
    if (!admin || !admin.passwordHash) {
      return next(new AppError(401, 'Invalid admin email or password.'));
    }

    const match = await bcrypt.compare(password, admin.passwordHash);
    if (!match) {
      return next(new AppError(401, 'Invalid admin email or password.'));
    }

    const tokens = signTokens(admin);
    admin.refreshTokenHash = hashToken(tokens.refreshToken);
    saveDb(db);
    setAuthCookies(req, res, tokens.accessToken, tokens.refreshToken);

    res.json({ user: toSafeUser(admin) });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login/guard', validateBody(guardLoginSchema), async (req, res, next) => {
  try {
    const { guardId, pin } = req.body as { guardId: string; pin: string };
    const db = getDb();
    const guard = db.users.find(
      (u) => u.role === 'guard' && u.guardId?.toUpperCase() === guardId.trim().toUpperCase()
    );
    if (!guard || !guard.pinHash) {
      return next(new AppError(401, 'Invalid Guard ID or PIN.'));
    }

    const match = await bcrypt.compare(pin.trim(), guard.pinHash);
    if (!match) {
      return next(new AppError(401, 'Invalid Guard ID or PIN.'));
    }

    const tokens = signTokens(guard);
    guard.refreshTokenHash = hashToken(tokens.refreshToken);
    saveDb(db);
    setAuthCookies(req, res, tokens.accessToken, tokens.refreshToken);

    res.json({ user: toSafeUser(guard) });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', (req, res, next) => {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!token) {
    return next(new AppError(401, 'Refresh token missing.'));
  }
  const db = getDb();
  const user = db.users.find((u) => u.refreshTokenHash === hashToken(token));
  if (!user) {
    clearAuthCookies(req, res);
    return next(new AppError(401, 'Invalid refresh session.'));
  }
  const tokens = signTokens(user);
  user.refreshTokenHash = hashToken(tokens.refreshToken);
  saveDb(db);
  setAuthCookies(req, res, tokens.accessToken, tokens.refreshToken);
  res.json({ user: toSafeUser(user) });
});

authRouter.post('/logout', (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (token) {
    const db = getDb();
    const user = db.users.find((u) => u.refreshTokenHash === hashToken(token));
    if (user) {
      user.refreshTokenHash = null;
      saveDb(db);
    }
  }
  clearAuthCookies(req, res);
  res.json({ ok: true });
});

authRouter.get('/session', (req, res) => {
  const accessToken = req.cookies?.gh_access as string | undefined;
  const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  const db = getDb();

  if (accessToken) {
    try {
      const payload = jwt.verify(accessToken, env.jwtAccessSecret) as { sub?: string };
      const user = db.users.find((u) => u.id === payload.sub);
      if (user) {
        return res.json({ user: toSafeUser(user) });
      }
    } catch {
      // fall through to refresh check
    }
  }

  if (refreshToken) {
    const user = db.users.find((u) => u.refreshTokenHash === hashToken(refreshToken));
    if (user) {
      const tokens = signTokens(user);
      user.refreshTokenHash = hashToken(tokens.refreshToken);
      saveDb(db);
      setAuthCookies(req, res, tokens.accessToken, tokens.refreshToken);
      return res.json({ user: toSafeUser(user) });
    }
  }

  return res.json({ user: null });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

authRouter.patch(
  '/admin/settings',
  requireAuth,
  requireRole('admin'),
  validateBody(adminSettingsSchema),
  async (req: AuthRequest, res, next) => {
    try {
      const { email, currentPassword, newPassword } = req.body as {
        email: string;
        currentPassword: string;
        newPassword?: string;
      };
      const db = getDb();
      const admin = db.users.find((u) => u.id === req.user!.id);
      if (!admin || !admin.passwordHash) {
        return next(new AppError(404, 'Admin account not found.'));
      }

      const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
      if (!valid) {
        return next(new AppError(401, 'Current password is incorrect.'));
      }

      const cleanEmail = email.trim().toLowerCase();
      const conflict = db.users.find(
        (u) => u.id !== admin.id && u.email?.toLowerCase() === cleanEmail
      );
      if (conflict) {
        return next(new AppError(409, 'Email is already in use by another account.'));
      }

      admin.email = cleanEmail;
      if (newPassword && newPassword.trim().length >= 6) {
        admin.passwordHash = await bcrypt.hash(newPassword.trim(), 10);
      }
      saveDb(db);
      res.json({ user: toSafeUser(admin), message: 'Admin credentials updated.' });
    } catch (err) {
      next(err);
    }
  }
);
