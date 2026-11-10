import type { Request } from 'express';
import { db, type Database } from '../db/index.js';
import { ensure, HttpError } from '../errors.js';
import { z } from 'zod';
export async function owned(
  table: 'plants' | 'spaces' | 'sensors' | 'alerts',
  id: string,
  userId: string,
  connection: Database = db,
  lock = false,
) {
  z.uuid().parse(id);
  let query = connection(table).where({ id, user_id: userId });
  if (table !== 'plants') query = query.whereNull('deleted_at');
  if (lock) query = query.forUpdate();
  const row = await query.first();
  ensure(row);
  return row;
}
export async function typeFor(
  id: string,
  userId: string,
  connection: Database = db,
  numeric = false,
) {
  z.uuid().parse(id);
  const row = await connection('measurement_types')
    .where({ id })
    .where((q) => q.whereNull('user_id').orWhere('user_id', userId))
    .first();
  ensure(row);
  if (numeric && row.data_type !== 'numeric')
    throw new HttpError(400, 'NUMERIC_REQUIRED', 'Choose a numeric measurement type.');
  return row;
}
export async function validateTarget(
  input: { target_type: string; target_id: string },
  userId: string,
  connection: Database = db,
) {
  await owned(
    input.target_type === 'plant' ? 'plants' : 'spaces',
    input.target_id,
    userId,
    connection,
  );
}
export function targetColumns(input: { target_type: string; target_id: string }) {
  return {
    plant_id: input.target_type === 'plant' ? input.target_id : null,
    space_id: input.target_type === 'space' ? input.target_id : null,
  };
}
export function withTarget(row: any) {
  return {
    ...row,
    target_type: row.plant_id ? 'plant' : 'space',
    target_id: row.plant_id ?? row.space_id,
  };
}
export function pagination(req: Request) {
  return z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      page_size: z.coerce.number().int().min(1).max(200).default(50),
    })
    .parse(req.query);
}
export async function page(query: any, req: Request, order = 'created_at', direction = 'desc') {
  const { page, page_size } = pagination(req);
  const count = await query.clone().clearSelect().clearOrder().count('* as count').first();
  const items = await query
    .clone()
    .orderBy(order, direction)
    .limit(page_size)
    .offset((page - 1) * page_size);
  return { items, page, page_size, total: Number(count.count) };
}
export function range(req: Request) {
  const data = z
    .object({
      from: z.iso.datetime({ offset: true }).optional(),
      to: z.iso.datetime({ offset: true }).optional(),
    })
    .parse(req.query);
  if (data.from && data.to && new Date(data.from) > new Date(data.to))
    throw new HttpError(400, 'DATE_RANGE', 'Start must be before end.');
  return data;
}
