import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { verifyCsrfCheck } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { adminRouter } from './routes/admin.routes';
import { authRouter } from './routes/auth.routes';
import { guardRouter } from './routes/guard.routes';
import { residentRouter } from './routes/resident.routes';

export function createExpressApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security middleware (frameguard & CSP disabled to keep AI Studio preview iframe functional)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          origin === env.clientOrigin ||
          origin.startsWith('http://localhost:') ||
          origin.endsWith('.run.app') ||
          origin.endsWith('.vercel.app')
        ) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Rate limit API calls
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/resident', authLimiter);

  // CSRF Origin / custom-header check for cookie-authenticated API mutations
  app.use('/api', verifyCsrfCheck);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'gatehouse-api' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/guard', guardRouter);
  app.use('/api/resident', residentRouter);
  app.use('/api/admin', adminRouter);

  // Central error handler
  app.use(errorHandler);

  return app;
}
