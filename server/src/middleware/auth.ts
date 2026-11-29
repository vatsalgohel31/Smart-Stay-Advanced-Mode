import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { getDb, saveDb } from '../db/store';
import type { SafeUser, UserRecord, UserRole } from '../utils/gateRules';
import { toSafeUser } from '../utils/gateRules';
import { AppError } from './errorHandler';

export const ACCESS_COOKIE = 'gh_access';
export const REFRESH_COOKIE = 'gh_refresh';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  flatId: string | null;
  type: 'access' | 'refresh';
}

export interface AuthRequest extends Request {
  user?: SafeUser;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signTokens(user: UserRecord): { accessToken: string; refreshToken: string } {
  const accessToken = jwt.sign(
    { sub: user.id, role: user.role, flatId: user.flatId, type: 'access' } satisfies JwtPayload,
    env.jwtAccessSecret,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    { sub: user.id, role: user.role, flatId: user.flatId, type: 'refresh' } satisfies JwtPayload,
    env.jwtRefreshSecret,
    { expiresIn: '7d' }
  );
  return { accessToken, refreshToken };
}

function getCookieOptions(req: Request, maxAgeMs: number) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const isHttps = req.secure || forwardedProto === 'https';
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
    maxAge: maxAgeMs,
    ...(isHttps ? { partitioned: true } : {}),
  };
}

export function setAuthCookies(
  req: Request,
  res: Response,
  accessToken: string,
  refreshToken: string
): void {
  res.cookie(ACCESS_COOKIE, accessToken, getCookieOptions(req, 15 * 60 * 1000));
  res.cookie(REFRESH_COOKIE, refreshToken, getCookieOptions(req, 7 * 24 * 60 * 60 * 1000));
}

export function clearAuthCookies(req: Request, res: Response): void {
  const opts = getCookieOptions(req, 0);
  res.clearCookie(ACCESS_COOKIE, opts);
  res.clearCookie(REFRESH_COOKIE, opts);
}

export function verifyCsrfCheck(req: Request, _res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'Gatehouse';
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;

  if (hasCustomHeader) {
    return next();
  }
  if (origin && host && origin.includes(host)) {
    return next();
  }
  return next(new AppError(403, 'CSRF verification failed'));
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const accessToken = req.cookies?.[ACCESS_COOKIE] as string | undefined;
  const refreshToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;

  const db = getDb();

  if (accessToken) {
    try {
      const decoded = jwt.verify(accessToken, env.jwtAccessSecret) as JwtPayload;
      if (decoded.type === 'access') {
        const user = db.users.find((u) => u.id === decoded.sub);
        if (user && (user.role !== 'resident' || user.isApproved)) {
          req.user = toSafeUser(user);
          return next();
        }
      }
    } catch {
      // Fall through to refresh token check
    }
  }

  if (refreshToken) {
    try {
      const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as JwtPayload;
      if (decoded.type === 'refresh') {
        const user = db.users.find((u) => u.id === decoded.sub);
        if (
          user &&
          user.refreshTokenHash &&
          user.refreshTokenHash === hashToken(refreshToken) &&
          (user.role !== 'resident' || user.isApproved)
        ) {
          const rotated = signTokens(user);
          user.refreshTokenHash = hashToken(rotated.refreshToken);
          saveDb(db);
          setAuthCookies(req, res, rotated.accessToken, rotated.refreshToken);
          req.user = toSafeUser(user);
          return next();
        }
      }
    } catch {
      // Invalid refresh token
    }
  }

  return next(new AppError(401, 'Authentication required. Please sign in.'));
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, `Access restricted to ${roles.join(' or ')} role.`));
    }
    next();
  };
}

export function requireResidentFlatAccess(req: AuthRequest, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError(401, 'Authentication required.'));
  }
  if (req.user.role === 'resident') {
    if (!req.user.isApproved || !req.user.flatId) {
      return next(new AppError(403, 'Resident account must be approved and assigned to a flat.'));
    }
    const requestedFlatId = req.params.flatId || (req.query.flatId as string | undefined);
    if (requestedFlatId && requestedFlatId !== req.user.flatId) {
      return next(new AppError(403, 'Residents can only access records for their own flat.'));
    }
  }
  next();
}
