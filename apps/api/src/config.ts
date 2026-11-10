import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
loadEnv({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
import path from 'node:path';
const required = (key: string) => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required. Run node scripts/setup-env.mjs.`);
  return value;
};
export const config = {
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://plant:plant@localhost:5432/plant_manager',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  port: Number(process.env.PORT ?? 3000),
  origin: process.env.APP_ORIGIN ?? 'http://localhost:8080',
  jwtSecret: required('JWT_SECRET'),
  csrfSecret: required('CSRF_SECRET'),
  encryptionKey: required('ENCRYPTION_KEY'),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  allowRegistration: process.env.ALLOW_REGISTRATION === 'true',
  storage: path.resolve(process.env.STORAGE_DIR ?? 'storage'),
  pollSeconds: Math.max(30, Number(process.env.POLL_INTERVAL_SECONDS ?? 300)),
};
if (!/^[a-f0-9]{64}$/i.test(config.encryptionKey))
  throw new Error('ENCRYPTION_KEY must be 32 random bytes encoded as 64 hex characters.');
if (config.jwtSecret.length < 32 || config.csrfSecret.length < 32)
  throw new Error('JWT_SECRET and CSRF_SECRET must each contain at least 32 characters.');
