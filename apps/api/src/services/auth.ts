import jwt from 'jsonwebtoken';
import { randomUUID, randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response, RequestHandler } from 'express';
import { db, type Database } from '../db/index.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { tokenHash } from './crypto.js';
declare global {
  namespace Express {
    interface Request {
      userId: string;
      sessionId: string;
    }
  }
}
const cookie = {
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: 'strict' as const,
  path: '/',
};
export async function issueSession(
  userId: string,
  res: Response,
  connection: Database = db,
  sessionId = randomUUID(),
) {
  const refresh = jwt.sign(
    { sub: userId, sid: sessionId, kind: 'refresh', nonce: randomBytes(16).toString('hex') },
    config.jwtSecret,
    { expiresIn: '30d', issuer: 'plant-manager', audience: 'plant-manager' },
  );
  await connection('refresh_sessions')
    .insert({
      id: sessionId,
      user_id: userId,
      token_hash: tokenHash(refresh),
      expires_at: new Date(Date.now() + 30 * 86400000),
    })
    .onConflict('id')
    .merge({ token_hash: tokenHash(refresh) });
  const access = jwt.sign({ sub: userId, sid: sessionId, kind: 'access' }, config.jwtSecret, {
    expiresIn: '15m',
    issuer: 'plant-manager',
    audience: 'plant-manager',
  });
  res.cookie('pm_access', access, { ...cookie, maxAge: 15 * 60000 });
  res.cookie('pm_refresh', refresh, { ...cookie, maxAge: 30 * 86400000 });
}
export function claims(token: string, kind: string) {
  try {
    const value = jwt.verify(token, config.jwtSecret, {
      issuer: 'plant-manager',
      audience: 'plant-manager',
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;
    if (value.kind !== kind || !value.sub || !value.sid) throw new Error();
    return value;
  } catch {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in again.');
  }
}
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const value = claims(req.cookies.pm_access ?? '', 'access');
    const session = await db('refresh_sessions')
      .where({ id: value.sid, user_id: value.sub })
      .whereNull('revoked_at')
      .where('expires_at', '>', new Date())
      .first();
    if (!session) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in again.');
    req.userId = value.sub!;
    req.sessionId = value.sid;
    next();
  } catch (e) {
    next(e);
  }
};
const signature = (value: string) =>
  createHmac('sha256', config.csrfSecret).update(value).digest('hex');
export function csrfToken(req: Request, res: Response) {
  let token = req.cookies.pm_csrf;
  if (!validCsrf(token)) {
    const nonce = randomBytes(24).toString('hex');
    token = `${nonce}.${signature(nonce)}`;
    res.cookie('pm_csrf', token, { ...cookie, httpOnly: false, maxAge: 30 * 86400000 });
  }
  return token;
}
function validCsrf(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  const [nonce, sign] = token.split('.');
  if (!nonce || !sign) return false;
  const a = Buffer.from(sign);
  const b = Buffer.from(signature(nonce));
  return a.length === b.length && timingSafeEqual(a, b);
}
export const csrf: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (origin && origin !== config.origin) {
    next(new HttpError(403, 'ORIGIN', 'The request origin is not allowed.'));
    return;
  }
  const token = req.headers['x-csrf-token'];
  if (!validCsrf(token) || token !== req.cookies.pm_csrf) {
    next(new HttpError(403, 'CSRF', 'Reload this page and try again.'));
    return;
  }
  next();
};
export function clearSession(res: Response) {
  res.clearCookie('pm_access', cookie);
  res.clearCookie('pm_refresh', cookie);
}
