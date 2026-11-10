import { randomUUID } from 'node:crypto';
import { db } from '../db/index.js';
import { owned } from '../repositories/index.js';
import { HttpError } from '../errors.js';
export async function createPlant(userId: string, input: any) {
  return db.transaction(async (tx) => {
    await owned('spaces', input.space_id, userId, tx, true);
    const now = new Date();
    const [plant] = await tx('plants')
      .insert({ ...input, id: randomUUID(), user_id: userId, created_at: now, updated_at: now })
      .returning('*');
    await tx('plant_space_history').insert({
      id: randomUUID(),
      plant_id: plant.id,
      space_id: input.space_id,
      moved_in_at: now,
    });
    return plant;
  });
}
export async function movePlant(userId: string, plantId: string, spaceId: string) {
  return db.transaction(async (tx) => {
    const plant = await owned('plants', plantId, userId, tx, true);
    await owned('spaces', spaceId, userId, tx, true);
    if (plant.space_id === spaceId) return plant;
    const { rows } = await tx.raw('SELECT clock_timestamp() AS now');
    const now = rows[0].now;
    await tx('plant_space_history')
      .where({ plant_id: plantId })
      .whereNull('moved_out_at')
      .update({ moved_out_at: now });
    await tx('plant_space_history').insert({
      id: randomUUID(),
      plant_id: plantId,
      space_id: spaceId,
      moved_in_at: now,
    });
    // Active room warnings cease to apply when the plant leaves that room.
    const oldRules = await tx('alerts')
      .where({ space_id: plant.space_id, user_id: userId })
      .select('id');
    await tx('alert_events')
      .where({ plant_id: plantId, status: 'active' })
      .whereIn(
        'alert_id',
        oldRules.map((r) => r.id),
      )
      .update({ status: 'resolved', resolved_at: now });
    const [updated] = await tx('plants')
      .where({ id: plantId })
      .update({ space_id: spaceId, updated_at: now })
      .returning('*');
    return updated;
  });
}
export async function deleteSpace(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await owned('spaces', id, userId, tx, true);
    const plant = await tx('plants').where({ space_id: id }).first();
    if (plant)
      throw new HttpError(
        409,
        'SPACE_OCCUPIED',
        'Move the plants to another space before removing this space.',
      );
    await tx('spaces').where({ id }).update({ deleted_at: new Date() });
    await tx('sensors')
      .where({ space_id: id })
      .update({ is_active: false, deleted_at: new Date(), version: randomUUID() });
    const alerts = await tx('alerts').where({ space_id: id }).select('id');
    await tx('alerts').where({ space_id: id }).update({ is_active: false, deleted_at: new Date() });
    await tx('alert_events')
      .whereIn(
        'alert_id',
        alerts.map((a) => a.id),
      )
      .where({ status: 'active' })
      .update({ status: 'resolved', resolved_at: new Date() });
  });
}
