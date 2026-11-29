import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const runtimeAccessSecret =
  process.env.JWT_ACCESS_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const runtimeRefreshSecret =
  process.env.JWT_REFRESH_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  jwtAccessSecret: runtimeAccessSecret,
  jwtRefreshSecret: runtimeRefreshSecret,
  otpProvider: (process.env.OTP_PROVIDER || 'mock') as 'mock' | 'twilio' | 'msg91',
  devOtpCode: '123456',
};
