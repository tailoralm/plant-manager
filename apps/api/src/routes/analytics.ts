import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { owned, typeFor } from '../repositories/index.js';
import { HttpError } from '../errors.js';
export const analytics = Router();
analytics.get('/dashboard/summary', async (req, res) => {
  const [plants, spaces, sensors, active] = await Promise.all([
    db('plants').where({ user_id: req.userId }).count('* as count').first(),
    db('spaces').where({ user_id: req.userId }).whereNull('deleted_at').count('* as count').first(),
    db('sensors')
      .where({ user_id: req.userId, is_active: true })
      .whereNull('deleted_at')
      .count('* as count')
      .first(),
    db('alert_events as e')
      .join('alerts as a', 'a.id', 'e.alert_id')
      .where({ 'a.user_id': req.userId, 'e.status': 'active' })
      .count('* as count')
      .first(),
  ]);
  const recent = await db.raw(
    `SELECT * FROM (
 SELECT m.id,m.plant_id,p.title AS plant_title,t.label AS title,m.created_at AS at,'measurement' AS kind FROM plant_measurements m JOIN plants p ON p.id=m.plant_id JOIN measurement_types t ON t.id=m.measurement_type_id WHERE p.user_id=?
 UNION ALL SELECT c.id,c.plant_id,p.title,left(c.content,120),c.created_at,'comment' FROM plant_comments c JOIN plants p ON p.id=c.plant_id WHERE p.user_id=?
 UNION ALL SELECT f.id,f.plant_id,p.title,coalesce(nullif(f.caption,''),'Photo added'),f.created_at,'photo' FROM plant_photos f JOIN plants p ON p.id=f.plant_id WHERE p.user_id=?
 ) activity ORDER BY at DESC LIMIT 12`,
    [req.userId, req.userId, req.userId],
  );
  res.json({
    plants: Number(plants?.count),
    spaces: Number(spaces?.count),
    sensors: Number(sensors?.count),
    active_alerts: Number(active?.count),
    recent_activity: recent.rows,
  });
});
analytics.get('/monitoring/charts', async (req, res) => {
  const input = z
    .object({
      plant_id: z.string().optional(),
      space_id: z.uuid().optional(),
      measurement_type: z.uuid().optional(),
      from: z.iso.datetime({ offset: true }).optional(),
      to: z.iso.datetime({ offset: true }).optional(),
      granularity: z.enum(['hour', 'day']).default('day'),
    })
    .parse(req.query);
  const to = input.to ?? new Date().toISOString(),
    from = input.from ?? new Date(Date.now() - 7 * 86400000).toISOString();
  if (
    new Date(from) > new Date(to) ||
    new Date(to).getTime() - new Date(from).getTime() > 366 * 86400000
  )
    throw new HttpError(400, 'DATE_RANGE', 'Choose a date range of no more than one year.');
  if (input.space_id) await owned('spaces', input.space_id, req.userId);
  if (input.measurement_type) await typeFor(input.measurement_type, req.userId);
  const ids = input.plant_id ? z.array(z.uuid()).max(20).parse(input.plant_id.split(',')) : [];
  for (const id of ids) await owned('plants', id, req.userId);
  const base = () =>
    db('plant_measurements as m')
      .join('plants as p', 'p.id', 'm.plant_id')
      .join('measurement_types as t', 't.id', 'm.measurement_type_id')
      .where('p.user_id', req.userId)
      .whereBetween('m.recorded_at', [from, to])
      .modify((q) => {
        if (ids.length) q.whereIn('p.id', ids);
        if (input.space_id)
          q.whereExists(
            db('plant_space_history as h')
              .select(db.raw('1'))
              .whereRaw('h.plant_id = p.id')
              .where('h.space_id', input.space_id)
              .whereRaw('h.moved_in_at <= m.recorded_at')
              .where((x) =>
                x.whereNull('h.moved_out_at').orWhereRaw('h.moved_out_at > m.recorded_at'),
              ),
          );
      });
  const numeric = base().where('m.data_type', 'numeric');
  if (input.measurement_type) numeric.where('t.id', input.measurement_type);
  const points = await numeric
    .select(
      'p.id as plant_id',
      'p.title as plant_title',
      't.id as measurement_type_id',
      't.label',
      't.unit',
    )
    .select(
      db.raw("date_trunc(?,m.recorded_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket", [
        input.granularity,
      ]),
    )
    .avg('m.numeric_value as average')
    .min('m.numeric_value as minimum')
    .max('m.numeric_value as maximum')
    .count('* as count')
    .groupBy('p.id', 'p.title', 't.id', 't.label', 't.unit', 'bucket')
    .orderBy('bucket');
  const events = await base()
    .where('m.data_type', 'event')
    .select('m.id', 'm.plant_id', 'p.title as plant_title', 't.label', 'm.recorded_at as at')
    .limit(1000);
  const photosQuery = db('plant_photos as f')
    .join('plants as p', 'p.id', 'f.plant_id')
    .where('p.user_id', req.userId)
    .whereBetween('f.taken_at', [from, to])
    .select('f.id', 'f.plant_id', 'p.title as plant_title', 'f.taken_at as at')
    .select(db.raw("'Photo' as label"));
  if (ids.length) photosQuery.whereIn('p.id', ids);
  if (input.space_id)
    photosQuery.whereExists(
      db('plant_space_history as h')
        .select(db.raw('1'))
        .whereRaw('h.plant_id=p.id')
        .where('h.space_id', input.space_id)
        .whereRaw('h.moved_in_at<=f.taken_at')
        .where((q) => q.whereNull('h.moved_out_at').orWhereRaw('h.moved_out_at>f.taken_at')),
    );
  const photos = await photosQuery.limit(1000);
  res.json({
    from,
    to,
    granularity: input.granularity,
    points: points.map((p) => ({
      ...p,
      average: Number(p.average),
      minimum: Number(p.minimum),
      maximum: Number(p.maximum),
      count: Number(p.count),
    })),
    events: [...events, ...photos].sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
    ),
  });
});
