import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { credentials, registration } from '@plant-manager/contracts';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { hashPassword, verifyPassword, tokenHash } from '../services/crypto.js';
import { authenticate, claims, clearSession, csrfToken, issueSession } from '../services/auth.js';
export const auth = Router();
const publicUser = (row: any) => ({ id: row.id, name: row.name, email: row.email });
auth.get('/status', async (req, res) =>
  res.json({
    registration_open: config.allowRegistration || !(await db('users').first('id')),
    csrf_token: csrfToken(req, res),
  }),
);
auth.use(
  rateLimit({
    windowMs: 15 * 60000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: { code: 'RATE_LIMIT', message: 'Too many authentication attempts. Try again later.' },
    },
  }),
);
auth.post('/register', async (req, res) => {
  const input = registration.parse(req.body);
  const hash = await hashPassword(input.password);
  const user = await db.transaction(async (tx) => {
    await tx.raw('SELECT pg_advisory_xact_lock(17761101)');
    if (!config.allowRegistration && (await tx('users').first('id')))
      throw new HttpError(
        403,
        'REGISTRATION_CLOSED',
        'Registration is closed. Ask the server owner to enable it.',
      );
    const [user] = await tx('users')
      .insert({ id: randomUUID(), name: input.name, email: input.email, password_hash: hash })
      .returning('*');
    await issueSession(user.id, res, tx);
    return user;
  });
  res.status(201).json(publicUser(user));
});
auth.post('/login', async (req, res) => {
  const input = credentials.parse(req.body);
  const user = await db('users').where({ email: input.email }).first();
  // Use the same expensive hash operation for unknown addresses.
  const valid = user
    ? await verifyPassword(input.password, user.password_hash)
    : (await hashPassword(input.password), false);
  if (!valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  await issueSession(user.id, res);
  res.json(publicUser(user));
});
auth.post('/refresh', async (req, res) => {
  const token = req.cookies.pm_refresh ?? '';
  const value = claims(token, 'refresh');
  await db.transaction(async (tx) => {
    const session = await tx('refresh_sessions')
      .where({ id: value.sid, user_id: value.sub })
      .forUpdate()
      .first();
    if (
      !session ||
      session.revoked_at ||
      new Date(session.expires_at) < new Date() ||
      session.token_hash !== tokenHash(token)
    )
      throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in again.');
    await issueSession(value.sub!, res, tx, value.sid);
  });
  res.json({ ok: true });
});
auth.post('/logout', async (req, res) => {
  try {
    const value = claims(req.cookies.pm_refresh ?? '', 'refresh');
    await db('refresh_sessions')
      .where({ id: value.sid, user_id: value.sub })
      .update({ revoked_at: new Date() });
  } catch {}
  clearSession(res);
  res.status(204).end();
});
export const users = Router();
users.use(authenticate);
users.get('/me', async (req, res) =>
  res.json(publicUser(await db('users').where({ id: req.userId }).first())),
);
users.patch('/me', async (req, res) => {
  const input = z
    .object({
      name: z.string().trim().min(1).max(200).optional(),
      email: z
        .email()
        .transform((v) => v.toLowerCase())
        .optional(),
      current_password: z.string().optional(),
      new_password: z.string().min(10).max(200).optional(),
    })
    .parse(req.body);
  const user = await db('users').where({ id: req.userId }).first();
  if (input.email || input.new_password) {
    if (
      !input.current_password ||
      !(await verifyPassword(input.current_password, user.password_hash))
    )
      throw new HttpError(400, 'PASSWORD', 'The current password is incorrect.');
  }
  const update: any = { updated_at: new Date() };
  if (input.name) update.name = input.name;
  if (input.email) update.email = input.email;
  if (input.new_password) update.password_hash = await hashPassword(input.new_password);
  await db.transaction(async (tx) => {
    await tx('users').where({ id: req.userId }).update(update);
    if (input.new_password)
      await tx('refresh_sessions')
        .where({ user_id: req.userId })
        .update({ revoked_at: new Date() });
  });
  if (input.new_password) {
    clearSession(res);
  }
  res.json(publicUser({ ...user, ...update }));
});
