import { randomUUID } from 'node:crypto';
import { db, type Database } from '../db/index.js';
import { owned, typeFor } from '../repositories/index.js';
import { ensure, HttpError } from '../errors.js';
export function compare(value: number, condition: string, threshold: number) {
  switch (condition) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
    case 'eq':
      return value === threshold;
    default:
      throw new Error('Unsupported comparison.');
  }
}
export function validateValue(type: string, value: unknown) {
  if (
    (type === 'numeric' && (typeof value !== 'number' || !Number.isFinite(value))) ||
    (type === 'boolean' && typeof value !== 'boolean') ||
    (type === 'event' && value !== null)
  )
    throw new HttpError(
      400,
      'VALUE_TYPE',
      `This measurement requires a ${type === 'event' ? 'null event' : type} value.`,
    );
}
export const measurementView = (row: any) => ({
  ...row,
  value:
    row.data_type === 'numeric'
      ? row.numeric_value
      : row.data_type === 'boolean'
        ? row.boolean_value
        : null,
});
export async function evaluateMeasurement(connection: Database, measurement: any, userId: string) {
  if (measurement.data_type !== 'numeric') return;
  const latest = await connection('plant_measurements')
    .where({ plant_id: measurement.plant_id, measurement_type_id: measurement.measurement_type_id })
    .orderBy('recorded_at', 'desc')
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .first();
  if (latest?.id !== measurement.id) return;
  const history = await connection('plant_space_history')
    .where({ plant_id: measurement.plant_id })
    .where('moved_in_at', '<=', measurement.recorded_at)
    .where((q) => q.whereNull('moved_out_at').orWhere('moved_out_at', '>', measurement.recorded_at))
    .first();
  const alerts = await connection('alerts')
    .where({
      user_id: userId,
      measurement_type_id: measurement.measurement_type_id,
      is_active: true,
    })
    .whereNull('deleted_at')
    .where((q) =>
      q
        .where('plant_id', measurement.plant_id)
        .orWhere('space_id', history?.space_id ?? randomUUID()),
    )
    .orderBy('id')
    .forUpdate();
  for (const alert of alerts) {
    const state = await connection('alert_states')
      .where({ alert_id: alert.id, plant_id: measurement.plant_id })
      .first();
    if (
      state &&
      (new Date(state.recorded_at) > new Date(measurement.recorded_at) ||
        state.measurement_id === measurement.id)
    )
      continue;
    const active = await connection('alert_events')
      .where({ alert_id: alert.id, plant_id: measurement.plant_id, status: 'active' })
      .first();
    if (compare(measurement.numeric_value, alert.condition, alert.threshold_value)) {
      if (!active)
        await connection('alert_events').insert({
          id: randomUUID(),
          alert_id: alert.id,
          plant_id: measurement.plant_id,
          triggered_value: measurement.numeric_value,
          status: 'active',
          triggered_at: measurement.recorded_at,
        });
    } else if (active)
      await connection('alert_events')
        .where({ id: active.id })
        .update({ status: 'resolved', resolved_at: measurement.recorded_at });
    await connection('alert_states')
      .insert({
        alert_id: alert.id,
        plant_id: measurement.plant_id,
        recorded_at: measurement.recorded_at,
        measurement_id: measurement.id,
      })
      .onConflict(['alert_id', 'plant_id'])
      .merge();
  }
}
export async function insertMeasurement(
  connection: Database,
  userId: string,
  plantId: string,
  input: any,
  source = 'manual',
  readingId?: string,
) {
  const type = await typeFor(input.measurement_type_id, userId, connection);
  validateValue(type.data_type, input.value);
  const [row] = await connection('plant_measurements')
    .insert({
      id: randomUUID(),
      plant_id: plantId,
      measurement_type_id: type.id,
      data_type: type.data_type,
      numeric_value: type.data_type === 'numeric' ? input.value : null,
      boolean_value: type.data_type === 'boolean' ? input.value : null,
      source,
      sensor_reading_id: readingId ?? null,
      recorded_at: input.recorded_at ?? new Date(),
    })
    .returning('*');
  await evaluateMeasurement(connection, row, userId);
  return measurementView(row);
}
export async function manualMeasurement(userId: string, plantId: string, input: any) {
  return db.transaction(async (tx) => {
    await owned('plants', plantId, userId, tx, true);
    return insertMeasurement(tx, userId, plantId, input);
  });
}
export async function deleteMeasurement(userId: string, plantId: string, measurementId: string) {
  await db.transaction(async (tx) => {
    await owned('plants', plantId, userId, tx, true);
    const row = await tx('plant_measurements')
      .where({ id: measurementId, plant_id: plantId })
      .first();
    ensure(row);
    await tx('plant_measurements').where({ id: row.id }).delete();
    const rules = await tx('alerts')
      .where({ user_id: userId, measurement_type_id: row.measurement_type_id })
      .select('id');
    await tx('alert_states')
      .where({ plant_id: plantId })
      .whereIn(
        'alert_id',
        rules.map((r) => r.id),
      )
      .delete();
    const latest = await tx('plant_measurements')
      .where({ plant_id: plantId, measurement_type_id: row.measurement_type_id })
      .orderBy('recorded_at', 'desc')
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .first();
    if (latest) await evaluateMeasurement(tx, latest, userId);
    else
      await tx('alert_events')
        .where({ plant_id: plantId, status: 'active' })
        .whereIn(
          'alert_id',
          rules.map((r) => r.id),
        )
        .update({ status: 'resolved', resolved_at: new Date() });
  });
}
export interface Observation {
  sensor_id: string;
  sensor_version: string;
  integration_version: string;
  target_type: 'plant' | 'space';
  target_id: string;
  value: number;
  recorded_at: string;
  ingestion_key: string;
  raw_payload: unknown;
}
export async function ingestObservation(input: Observation) {
  validateValue('numeric', input.value);
  return db.transaction(async (tx) => {
    const sensor = await tx('sensors')
      .where({ id: input.sensor_id, version: input.sensor_version, is_active: true })
      .whereNull('deleted_at')
      .forUpdate()
      .first();
    if (!sensor) return { ignored: true };
    const integration = await tx('integrations')
      .where({ user_id: sensor.user_id, version: input.integration_version })
      .first();
    if (!integration) return { ignored: true };
    if (
      (sensor.plant_id ? 'plant' : 'space') !== input.target_type ||
      (sensor.plant_id ?? sensor.space_id) !== input.target_id
    )
      return { ignored: true };
    const [reading] = await tx('sensor_readings')
      .insert({
        id: randomUUID(),
        sensor_id: sensor.id,
        value: input.value,
        raw_payload: JSON.stringify(input.raw_payload),
        recorded_at: input.recorded_at,
        target_type: input.target_type,
        target_id: input.target_id,
        ingestion_key: input.ingestion_key,
      })
      .onConflict(['sensor_id', 'ingestion_key'])
      .ignore()
      .returning('*');
    if (!reading) return { duplicate: true };
    let ids: string[];
    if (input.target_type === 'plant') ids = [input.target_id];
    else
      ids = (
        await tx('plant_space_history')
          .where({ space_id: input.target_id })
          .where('moved_in_at', '<=', input.recorded_at)
          .where((q) => q.whereNull('moved_out_at').orWhere('moved_out_at', '>', input.recorded_at))
          .select('plant_id')
      ).map((r) => r.plant_id);
    const plants = await tx('plants')
      .where({ user_id: sensor.user_id })
      .whereIn('id', ids)
      .orderBy('id')
      .forUpdate();
    for (const plant of plants)
      await insertMeasurement(
        tx,
        sensor.user_id,
        plant.id,
        {
          measurement_type_id: sensor.measurement_type_id,
          value: input.value,
          recorded_at: input.recorded_at,
        },
        'sensor',
        reading.id,
      );
    return { reading_id: reading.id, plants: plants.length };
  });
}
