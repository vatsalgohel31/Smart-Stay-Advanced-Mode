import type { Server as HttpServer } from 'node:http';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from './config/env';
import { getDb } from './db/store';
import type { JwtPayload } from './middleware/auth';
import { ACCESS_COOKIE, REFRESH_COOKIE } from './middleware/auth';
import type {
  ComplaintRecord,
  MessageRecord,
  NoticeRecord,
  PollRecord,
  RegistrationRequestRecord,
  VisitorRecord,
} from './utils/gateRules';

let ioInstance: Server | null = null;

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function initSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
  });

  // Authenticate socket connections via httpOnly JWT cookie
  io.use((socket, next) => {
    const cookies = parseCookies(socket.handshake.headers.cookie);
    const token = cookies[ACCESS_COOKIE] || cookies[REFRESH_COOKIE];
    if (!token) {
      return next(new Error('Unauthorized socket connection'));
    }
    try {
      const secret = cookies[ACCESS_COOKIE] ? env.jwtAccessSecret : env.jwtRefreshSecret;
      const decoded = jwt.verify(token, secret) as JwtPayload;
      const user = getDb().users.find((u) => u.id === decoded.sub);
      if (!user) return next(new Error('User not found'));
      socket.data.user = {
        id: user.id,
        role: user.role,
        flatId: user.flatId,
      };
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { id: string; role: string; flatId: string | null } | undefined;
    if (user) {
      void socket.join(`role:${user.role}`);
      if (user.flatId) {
        void socket.join(`flat:${user.flatId}`);
      }
    }
  });

  // Keep cookieParser reference used cleanly
  void cookieParser;
  ioInstance = io;
  return io;
}

export function getIo(): Server | null {
  return ioInstance;
}

export function emitVisitorRequest(visitor: VisitorRecord): void {
  if (!ioInstance) return;
  ioInstance.to(`flat:${visitor.flatId}`).emit('visitor:request', visitor);
  ioInstance.to('role:admin').to('role:guard').emit('visitor:request', visitor);
}

export function emitVisitorUpdated(visitor: VisitorRecord): void {
  if (!ioInstance) return;
  ioInstance.to(`flat:${visitor.flatId}`).emit('visitor:updated', visitor);
  ioInstance.to('role:admin').to('role:guard').emit('visitor:updated', visitor);
}

export function emitNoticeCreated(notice: NoticeRecord): void {
  ioInstance?.emit('notice:created', notice);
}

export function emitNoticeDeleted(noticeId: string): void {
  ioInstance?.emit('notice:deleted', { id: noticeId });
}

export function emitMessageCreated(message: MessageRecord): void {
  ioInstance?.emit('message:created', message);
}

export function emitMessageDeleted(messageId: string): void {
  ioInstance?.emit('message:deleted', { id: messageId });
}

export function emitPollUpdated(event: 'poll:created' | 'poll:voted' | 'poll:closed', poll: PollRecord): void {
  ioInstance?.emit(event, poll);
}

export function emitComplaintUpdated(
  event: 'complaint:created' | 'complaint:updated',
  complaint: ComplaintRecord
): void {
  if (!ioInstance) return;
  ioInstance.to(`flat:${complaint.flatId}`).emit(event, complaint);
  ioInstance.to('role:admin').emit(event, complaint);
}

export function emitRegistrationUpdated(req: RegistrationRequestRecord): void {
  ioInstance?.to('role:admin').emit('registration:updated', req);
}
