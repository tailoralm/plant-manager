import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { db } from './db/index.js';
import { config } from './config.js';
import { authenticate, csrf } from './services/auth.js';
import { auth, users } from './routes/auth.js';
import { resources } from './routes/resources.js';
import { analytics } from './routes/analytics.js';
import { errorHandler, ensure } from './errors.js';
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'blob:', 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use((req, res, next) => {
    const started = Date.now();
    const id = randomUUID();
    res.setHeader('X-Request-Id', id);
    res.on('finish', () => {
      if (process.env.NODE_ENV !== 'test')
        console.log(
          JSON.stringify({
            level: 'info',
            request_id: id,
            method: req.method,
            path: req.path,
            status: res.statusCode,
            duration_ms: Date.now() - started,
          }),
        );
    });
    next();
  });
  app.get('/api/health', async (_req, res) => {
    try {
      await db.raw('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.use('/api', csrf);
  app.use('/api/auth', auth);
  app.use('/api/users', users);
  app.use('/api', authenticate, resources, analytics);
  app.get('/static/photos/:id', authenticate, async (req, res) => {
    const row = await db('plant_photos as f')
      .join('plants as p', 'p.id', 'f.plant_id')
      .where({ 'f.id': req.params.id, 'p.user_id': req.userId })
      .select('f.*')
      .first();
    ensure(row);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res
      .type('image/webp')
      .sendFile(
        path.join(config.storage, req.query.size === 'thumbnail' ? row.thumbnail_path : row.path),
      );
  });
  app.use('/api', (_req, res) =>
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } }),
  );
  const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist/browser');
  if (existsSync(web)) {
    app.use(express.static(web));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(web, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
