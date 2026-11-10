import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import multer from 'multer';
import {
  spacePatch,
  spaceInput,
  plantInput,
  plantPatch,
  measurementInput,
  measurementTypeInput,
  commentInput,
  alertInput,
  sensorInput,
  integrationInput,
} from '@plant-manager/contracts';
import { db } from '../db/index.js';
import { ensure } from '../errors.js';
import {
  owned,
  page,
  range,
  typeFor,
  validateTarget,
  targetColumns,
  withTarget,
} from '../repositories/index.js';
import { createPlant, movePlant, deleteSpace } from '../services/plants.js';
import { manualMeasurement, deleteMeasurement, measurementView } from '../services/measurements.js';
import { uploadPhoto, deletePhoto, deletePlant, photoView } from '../services/photos.js';
import { TuyaClient } from '../services/tuya.js';
import { encrypt, decrypt } from '../services/crypto.js';
export const resources = Router();
const params = (req: any) => {
  for (const value of Object.values(req.params)) z.uuid().parse(value);
};
resources.use((req, _res, next) => {
  params(req);
  next();
});
const plantSelect = () =>
  db('plants as p')
    .leftJoin('spaces as s', 's.id', 'p.space_id')
    .select('p.*', 's.name as space_name')
    .select(
      db.raw(
        "CASE WHEN p.main_photo_id IS NULL THEN NULL ELSE '/static/photos/' || p.main_photo_id || chr(63) || 'size=thumbnail' END AS main_photo_url",
      ),
    )
    .select(
      db.raw(
        "EXISTS (SELECT 1 FROM alert_events e JOIN alerts a ON a.id=e.alert_id WHERE e.plant_id=p.id AND e.status='active' AND a.deleted_at IS NULL) AS has_alert",
      ),
    );
resources.get('/spaces', async (req, res) => {
  const query = db('spaces as s')
    .where({ 's.user_id': req.userId })
    .whereNull('s.deleted_at')
    .select('s.*')
    .select(db.raw('(SELECT count(*)::int FROM plants p WHERE p.space_id=s.id) AS plant_count'))
    .select(
      db.raw(
        "EXISTS (SELECT 1 FROM alert_events e JOIN plants p ON p.id=e.plant_id WHERE p.space_id=s.id AND e.status='active') AS has_alert",
      ),
    );
  res.json(await page(query, req, 's.created_at'));
});
resources.post('/spaces', async (req, res) => {
  const input = spaceInput.parse(req.body);
  const [row] = await db('spaces')
    .insert({ ...input, id: randomUUID(), user_id: req.userId })
    .returning('*');
  res.status(201).json(row);
});
resources.get('/spaces/:id', async (req, res) =>
  res.json(await owned('spaces', req.params.id as string, req.userId)),
);
resources.patch('/spaces/:id', async (req, res) => {
  await owned('spaces', req.params.id as string, req.userId);
  const input = spacePatch.parse(req.body);
  const [row] = await db('spaces')
    .where({ id: req.params.id, user_id: req.userId })
    .update({ ...input, updated_at: new Date() })
    .returning('*');
  res.json(row);
});
resources.delete('/spaces/:id', async (req, res) => {
  await deleteSpace(req.userId, req.params.id as string);
  res.status(204).end();
});
resources.get('/spaces/:id/plants', async (req, res) => {
  await owned('spaces', req.params.id as string, req.userId);
  res.json(
    await page(
      plantSelect().where({ 'p.user_id': req.userId, 'p.space_id': req.params.id }),
      req,
      'p.created_at',
    ),
  );
});
resources.get('/plants', async (req, res) => {
  const query = plantSelect().where({ 'p.user_id': req.userId });
  if (req.query.space_id) query.where('p.space_id', z.uuid().parse(req.query.space_id));
  res.json(await page(query, req, 'p.created_at'));
});
resources.post('/plants', async (req, res) =>
  res.status(201).json(await createPlant(req.userId, plantInput.parse(req.body))),
);
resources.get('/plants/:id', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const plant = await plantSelect()
    .where({ 'p.id': req.params.id, 'p.user_id': req.userId })
    .first();
  const readings = await db.raw(
    `SELECT DISTINCT ON (m.measurement_type_id) m.*,t.label,t.unit FROM plant_measurements m JOIN measurement_types t ON t.id=m.measurement_type_id WHERE m.plant_id=? ORDER BY m.measurement_type_id,m.recorded_at DESC,m.created_at DESC`,
    [plant.id],
  );
  res.json({ ...plant, latest_measurements: readings.rows.map(measurementView) });
});
resources.patch('/plants/:id', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const input = plantPatch.parse(req.body);
  if (input.main_photo_id)
    ensure(
      await db('plant_photos').where({ id: input.main_photo_id, plant_id: req.params.id }).first(),
    );
  const [row] = await db('plants')
    .where({ id: req.params.id, user_id: req.userId })
    .update({ ...input, updated_at: new Date() })
    .returning('*');
  res.json(row);
});
resources.delete('/plants/:id', async (req, res) => {
  await deletePlant(req.userId, req.params.id as string);
  res.status(204).end();
});
resources.post('/plants/:id/move', async (req, res) =>
  res.json(
    await movePlant(
      req.userId,
      req.params.id as string,
      z.object({ space_id: z.uuid() }).parse(req.body).space_id,
    ),
  ),
);
resources.get('/plants/:id/space-history', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  res.json(
    await page(
      db('plant_space_history as h')
        .join('spaces as s', 's.id', 'h.space_id')
        .where('h.plant_id', req.params.id)
        .select('h.*', 's.name as space_name'),
      req,
      'h.moved_in_at',
    ),
  );
});
resources.get('/measurement-types', async (req, res) =>
  res.json(
    await page(
      db('measurement_types').where((q) => q.whereNull('user_id').orWhere('user_id', req.userId)),
      req,
      'label',
      'asc',
    ),
  ),
);
resources.post('/measurement-types', async (req, res) => {
  const input = measurementTypeInput.parse(req.body);
  const [row] = await db('measurement_types')
    .insert({ ...input, id: randomUUID(), user_id: req.userId, is_system: false })
    .returning('*');
  res.status(201).json(row);
});
resources.get('/plants/:id/measurements', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const query = db('plant_measurements as m')
    .join('measurement_types as t', 't.id', 'm.measurement_type_id')
    .where('m.plant_id', req.params.id)
    .select('m.*', 't.label', 't.unit');
  if (req.query.type) query.where('m.measurement_type_id', z.uuid().parse(req.query.type));
  const dates = range(req);
  if (dates.from) query.where('m.recorded_at', '>=', dates.from);
  if (dates.to) query.where('m.recorded_at', '<=', dates.to);
  const result = await page(query, req, 'm.recorded_at');
  res.json({ ...result, items: result.items.map(measurementView) });
});
resources.post('/plants/:id/measurements', async (req, res) =>
  res
    .status(201)
    .json(
      await manualMeasurement(
        req.userId,
        req.params.id as string,
        measurementInput.parse(req.body),
      ),
    ),
);
resources.delete('/plants/:id/measurements/:measurementId', async (req, res) => {
  await deleteMeasurement(
    req.userId,
    req.params.id as string,
    z.uuid().parse(req.params.measurementId),
  );
  res.status(204).end();
});
resources.get('/plants/:id/photos', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const result = await page(db('plant_photos').where({ plant_id: req.params.id }), req, 'taken_at');
  res.json({ ...result, items: result.items.map(photoView) });
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 3 },
});
resources.post('/plants/:id/photos', upload.single('file'), async (req, res) => {
  ensure(req.file, 400, 'Choose an image to upload.');
  const input = z
    .object({
      caption: z.string().max(2000).default(''),
      taken_at: z.iso.datetime({ offset: true }).default(() => new Date().toISOString()),
    })
    .parse(req.body);
  res
    .status(201)
    .json(
      await uploadPhoto(
        req.userId,
        req.params.id as string,
        req.file.buffer,
        input.caption,
        input.taken_at,
      ),
    );
});
resources.delete('/plants/:id/photos/:photoId', async (req, res) => {
  await deletePhoto(req.userId, req.params.id as string, z.uuid().parse(req.params.photoId));
  res.status(204).end();
});
resources.get('/plants/:id/comments', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  res.json(await page(db('plant_comments').where({ plant_id: req.params.id }), req));
});
resources.post('/plants/:id/comments', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const input = commentInput.parse(req.body);
  const [row] = await db('plant_comments')
    .insert({ ...input, id: randomUUID(), plant_id: req.params.id })
    .returning('*');
  res.status(201).json(row);
});
resources.patch('/plants/:id/comments/:commentId', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const input = commentInput.parse(req.body);
  const [row] = await db('plant_comments')
    .where({ id: z.uuid().parse(req.params.commentId), plant_id: req.params.id })
    .update({ ...input, updated_at: new Date() })
    .returning('*');
  ensure(row);
  res.json(row);
});
resources.delete('/plants/:id/comments/:commentId', async (req, res) => {
  await owned('plants', req.params.id as string, req.userId);
  const rows = await db('plant_comments')
    .where({ id: z.uuid().parse(req.params.commentId), plant_id: req.params.id })
    .delete();
  ensure(rows);
  res.status(204).end();
});
// Literal event routes precede the parameterized alert detail route.
resources.get('/alerts/events', async (req, res) => {
  const query = db('alert_events as e')
    .join('alerts as a', 'a.id', 'e.alert_id')
    .join('plants as p', 'p.id', 'e.plant_id')
    .where('a.user_id', req.userId)
    .select(
      'e.*',
      'a.name as alert_name',
      'p.title as plant_title',
      'a.condition',
      'a.threshold_value',
    );
  if (req.query.status)
    query.where('e.status', z.enum(['active', 'resolved']).parse(req.query.status));
  res.json(await page(query, req, 'e.triggered_at'));
});
resources.patch('/alerts/events/:id/resolve', async (req, res) => {
  const event = await db('alert_events as e')
    .join('alerts as a', 'a.id', 'e.alert_id')
    .where({ 'e.id': z.uuid().parse(req.params.id), 'a.user_id': req.userId })
    .select('e.*')
    .first();
  ensure(event);
  await db('alert_events')
    .where({ id: event.id, status: 'active' })
    .update({ status: 'resolved', resolved_at: new Date() });
  res.json({ ok: true });
});
for (const kind of ['alerts', 'sensors'] as const) {
  const schema = kind === 'alerts' ? alertInput : sensorInput;
  resources.get(`/${kind}`, async (req, res) => {
    const result = await page(db(kind).where({ user_id: req.userId }).whereNull('deleted_at'), req);
    const items = [];
    for (const row of result.items) {
      const reading =
        kind === 'sensors'
          ? await db('sensor_readings')
              .where({ sensor_id: row.id })
              .orderBy('recorded_at', 'desc')
              .first()
          : undefined;
      items.push({ ...withTarget(row), latest_reading: reading });
    }
    res.json({ ...result, items });
  });
  resources.post(`/${kind}`, async (req, res) => {
    const input = schema.parse(req.body);
    await validateTarget(input, req.userId);
    await typeFor(input.measurement_type_id, req.userId, db, true);
    const { target_type, target_id, ...rest } = input;
    const [row] = await db(kind)
      .insert({
        ...rest,
        ...targetColumns(input),
        id: randomUUID(),
        user_id: req.userId,
        ...(kind === 'sensors' ? { version: randomUUID() } : {}),
      })
      .returning('*');
    res.status(201).json(withTarget(row));
  });
  resources.get(`/${kind}/:id`, async (req, res) =>
    res.json(withTarget(await owned(kind, req.params.id as string, req.userId))),
  );
  resources.patch(`/${kind}/:id`, async (req, res) => {
    const current = await owned(kind, req.params.id as string, req.userId);
    const input = schema.parse({ ...withTarget(current), ...req.body });
    await validateTarget(input, req.userId);
    await typeFor(input.measurement_type_id, req.userId, db, true);
    const { target_type, target_id, ...rest } = input;
    const row = await db.transaction(async (tx) => {
      const [row] = await tx(kind)
        .where({ id: current.id, user_id: req.userId })
        .update({
          ...rest,
          ...targetColumns(input),
          updated_at: new Date(),
          ...(kind === 'sensors' ? { version: randomUUID() } : {}),
        })
        .returning('*');
      if (kind === 'alerts') {
        await tx('alert_events')
          .where({ alert_id: current.id, status: 'active' })
          .update({ status: 'resolved', resolved_at: new Date() });
        await tx('alert_states').where({ alert_id: current.id }).delete();
      }
      return row;
    });
    res.json(withTarget(row));
  });
  resources.delete(`/${kind}/:id`, async (req, res) => {
    const row = await owned(kind, req.params.id as string, req.userId);
    await db.transaction(async (tx) => {
      await tx(kind)
        .where({ id: row.id })
        .update({
          deleted_at: new Date(),
          is_active: false,
          ...(kind === 'sensors' ? { version: randomUUID() } : {}),
        });
      if (kind === 'alerts')
        await tx('alert_events')
          .where({ alert_id: row.id, status: 'active' })
          .update({ status: 'resolved', resolved_at: new Date() });
    });
    res.status(204).end();
  });
}
resources.get('/sensors/:id/readings', async (req, res) => {
  await owned('sensors', req.params.id as string, req.userId);
  res.json(
    await page(db('sensor_readings').where({ sensor_id: req.params.id }), req, 'recorded_at'),
  );
});
resources.get('/integrations/tuya', async (req, res) => {
  const row = await db('integrations').where({ user_id: req.userId, provider: 'tuya' }).first();
  res.json(
    row
      ? {
          connected: true,
          region: row.region,
          connected_at: row.connected_at,
          last_poll_at: row.last_poll_at,
          last_success_at: row.last_success_at,
          last_error: row.last_error,
        }
      : { connected: false },
  );
});
resources.post('/integrations/tuya/connect', async (req, res) => {
  const input = integrationInput.parse(req.body);
  const client = new TuyaClient(input);
  await client.ensureToken();
  await client.devices();
  await db('integrations')
    .insert({
      id: randomUUID(),
      user_id: req.userId,
      region: input.region,
      credentials_encrypted: encrypt(client.credentials),
      version: randomUUID(),
    })
    .onConflict(['user_id', 'provider'])
    .merge({
      region: input.region,
      credentials_encrypted: encrypt(client.credentials),
      version: randomUUID(),
      connected_at: new Date(),
      updated_at: new Date(),
      last_error: null,
    });
  res.json({ connected: true, region: input.region });
});
resources.delete('/integrations/tuya/disconnect', async (req, res) => {
  await db('integrations').where({ user_id: req.userId, provider: 'tuya' }).delete();
  res.status(204).end();
});
async function clientFor(userId: string) {
  const integration = await db('integrations').where({ user_id: userId, provider: 'tuya' }).first();
  ensure(integration, 400, 'Connect a Tuya account first.');
  return new TuyaClient(decrypt(integration.credentials_encrypted), fetch, async (value) => {
    await db('integrations')
      .where({ id: integration.id, version: integration.version })
      .update({ credentials_encrypted: encrypt(value), updated_at: new Date() });
  });
}
resources.get('/integrations/tuya/devices', async (req, res) => {
  const client = await clientFor(req.userId);
  res.json({ items: await client.devices() });
});
resources.get('/integrations/tuya/devices/:deviceId/specification', async (req, res) => {
  const client = await clientFor(req.userId);
  const devices = await client.devices();
  ensure(devices.some((d: any) => d.id === req.params.deviceId));
  res.json(await client.specification(String(req.params.deviceId)));
});
resources.get('/settings', async (req, res) => {
  const row = await db('settings').where({ user_id: req.userId }).first();
  res.json(row?.value ?? { theme: 'system' });
});
resources.patch('/settings', async (req, res) => {
  const input = z.object({ theme: z.enum(['light', 'dark', 'system']) }).parse(req.body);
  await db('settings')
    .insert({ user_id: req.userId, value: JSON.stringify(input) })
    .onConflict('user_id')
    .merge({ value: JSON.stringify(input) });
  res.json(input);
});
