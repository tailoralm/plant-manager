import path from 'node:path';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { owned } from '../repositories/index.js';
import { HttpError, ensure } from '../errors.js';
export const photoView = (row: any) => ({
  id: row.id,
  plant_id: row.plant_id,
  caption: row.caption,
  taken_at: row.taken_at,
  created_at: row.created_at,
  url: `/static/photos/${row.id}`,
  thumbnail_url: `/static/photos/${row.id}?size=thumbnail`,
});
export async function cleanupFiles() {
  const files = await db('file_cleanup').limit(100);
  for (const file of files) {
    try {
      await unlink(path.join(config.storage, file.path));
    } catch (e: any) {
      if (e.code !== 'ENOENT') continue;
    }
    await db('file_cleanup').where({ path: file.path }).delete();
  }
}
export async function uploadPhoto(
  userId: string,
  plantId: string,
  buffer: Buffer,
  caption: string,
  takenAt: string,
) {
  await owned('plants', plantId, userId);
  let original: Buffer, thumbnail: Buffer;
  try {
    const meta = await sharp(buffer, { limitInputPixels: 40000000 }).metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new Error();
    original = await sharp(buffer, { limitInputPixels: 40000000 })
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    thumbnail = await sharp(buffer, { limitInputPixels: 40000000 })
      .rotate()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  } catch {
    throw new HttpError(
      400,
      'INVALID_IMAGE',
      'Choose a valid JPEG, PNG or WebP image under 40 megapixels.',
    );
  }
  const id = randomUUID();
  const folder = `uploads/plants/${plantId}`;
  const full = `${folder}/${id}.webp`,
    thumb = `${folder}/${id}-thumb.webp`;
  await mkdir(path.join(config.storage, folder), { recursive: true });
  await writeFile(path.join(config.storage, full), original);
  await writeFile(path.join(config.storage, thumb), thumbnail);
  try {
    return await db.transaction(async (tx) => {
      const plant = await owned('plants', plantId, userId, tx, true);
      const [row] = await tx('plant_photos')
        .insert({
          id,
          plant_id: plantId,
          path: full,
          thumbnail_path: thumb,
          caption,
          taken_at: takenAt,
        })
        .returning('*');
      if (!plant.main_photo_id)
        await tx('plants').where({ id: plantId }).update({ main_photo_id: id });
      return photoView(row);
    });
  } catch (e) {
    await Promise.allSettled([
      unlink(path.join(config.storage, full)),
      unlink(path.join(config.storage, thumb)),
    ]);
    throw e;
  }
}
export async function deletePhoto(userId: string, plantId: string, id: string) {
  await db.transaction(async (tx) => {
    await owned('plants', plantId, userId, tx, true);
    const row = await tx('plant_photos').where({ id, plant_id: plantId }).first();
    ensure(row);
    await tx('file_cleanup')
      .insert([{ path: row.path }, { path: row.thumbnail_path }])
      .onConflict('path')
      .ignore();
    await tx('plant_photos').where({ id }).delete();
  });
  await cleanupFiles();
}
export async function deletePlant(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await owned('plants', id, userId, tx, true);
    const photos = await tx('plant_photos').where({ plant_id: id });
    if (photos.length)
      await tx('file_cleanup')
        .insert(photos.flatMap((p) => [{ path: p.path }, { path: p.thumbnail_path }]))
        .onConflict('path')
        .ignore();
    await tx('plants').where({ id }).delete();
  });
  await cleanupFiles();
}
