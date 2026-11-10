import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { db } from '../src/db/index.js';
import { migrate } from '../src/db/migrate.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { hashPassword, encrypt } from '../src/services/crypto.js';
import { createPlant, movePlant } from '../src/services/plants.js';
import { ingestObservation } from '../src/services/measurements.js';
import { pollIntegration } from '../src/services/polling.js';
const app = createApp();
let agent: ReturnType<typeof request.agent>,
  csrf: string,
  userId: string,
  space: any,
  plant: any,
  soil: any;
const password = 'A strong test password 123';
async function signedAgent() {
  const a = request.agent(app);
  const status = await a.get('/api/auth/status');
  return { a, token: status.body.csrf_token };
}
const post = (url: string, body: any) =>
  agent
    .post('/api' + url)
    .set('X-CSRF-Token', csrf)
    .send(body);
const patch = (url: string, body: any) =>
  agent
    .patch('/api' + url)
    .set('X-CSRF-Token', csrf)
    .send(body);
const remove = (url: string) => agent.delete('/api' + url).set('X-CSRF-Token', csrf);
beforeAll(async () => {
  await migrate();
  soil = await db('measurement_types').where({ key: 'soil_humidity', is_system: true }).first();
});
beforeEach(async () => {
  await db('plants').delete();
  await db('users').delete();
  config.allowRegistration = false;
  const setup = await signedAgent();
  agent = setup.a;
  csrf = setup.token;
  const user = await post('/auth/register', {
    name: 'Gardener',
    email: 'garden@example.com',
    password,
  });
  expect(user.status).toBe(201);
  userId = user.body.id;
  space = (await post('/spaces', { name: 'Living room', description: 'By the window' })).body;
  plant = (
    await post('/plants', { title: 'Fern', description: 'A thirsty friend', space_id: space.id })
  ).body;
});
afterAll(async () => {
  await db('plants').delete();
  await db('users').delete();
  await db.destroy();
});
describe('Account boundaries and sessions', () => {
  it('closes registration and rejects CSRF and wrong origins', async () => {
    expect(
      (await post('/auth/register', { name: 'Second', email: 'second@example.com', password }))
        .status,
    ).toBe(403);
    expect((await agent.post('/api/spaces').send({ name: 'No token' })).status).toBe(403);
    expect(
      (
        await agent
          .post('/api/spaces')
          .set('X-CSRF-Token', csrf)
          .set('Origin', 'https://untrusted.invalid')
          .send({ name: 'Wrong origin' })
      ).status,
    ).toBe(403);
  });
  it('serializes concurrent bootstrap registrations', async () => {
    await db('plants').delete();
    await db('users').delete();
    const a = await signedAgent(),
      b = await signedAgent();
    const results = await Promise.all([
      a.a
        .post('/api/auth/register')
        .set('X-CSRF-Token', a.token)
        .send({ name: 'A', email: 'a@example.com', password }),
      b.a
        .post('/api/auth/register')
        .set('X-CSRF-Token', b.token)
        .send({ name: 'B', email: 'b@example.com', password }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 403]);
    expect(Number((await db('users').count('* as n').first())?.n)).toBe(1);
  });
  it('rotates refresh tokens, rejects replay and revokes on logout', async () => {
    const login = await post('/auth/login', { email: 'garden@example.com', password });
    const cookies = login.headers['set-cookie'] as unknown as string[];
    const oldRefresh = cookies.find((c) => c.startsWith('pm_refresh='))!.split(';')[0];
    expect((await post('/auth/refresh', {})).status).toBe(200);
    expect(
      (
        await request(app)
          .post('/api/auth/refresh')
          .set('Cookie', [oldRefresh, `pm_csrf=${csrf}`])
          .set('X-CSRF-Token', csrf)
          .send({})
      ).status,
    ).toBe(401);
    expect((await post('/auth/logout', {})).status).toBe(204);
    expect((await agent.get('/api/users/me')).status).toBe(401);
  });
  it('revokes other sessions when the password changes', async () => {
    const other = await signedAgent();
    expect(
      (
        await other.a
          .post('/api/auth/login')
          .set('X-CSRF-Token', other.token)
          .send({ email: 'garden@example.com', password })
      ).status,
    ).toBe(200);
    expect(
      (
        await patch('/users/me', {
          current_password: password,
          new_password: 'A changed password 123',
        })
      ).status,
    ).toBe(200);
    expect((await other.a.get('/api/users/me')).status).toBe(401);
  });
  it('isolates plants, nested journals, target assignments and custom types', async () => {
    const otherId = randomUUID();
    await db('users').insert({
      id: otherId,
      name: 'Other',
      email: 'other@example.com',
      password_hash: await hashPassword(password),
    });
    const otherSpace = (
      await db('spaces')
        .insert({ id: randomUUID(), user_id: otherId, name: 'Private' })
        .returning('*')
    )[0];
    const otherPlant = await createPlant(otherId, {
      space_id: otherSpace.id,
      title: 'Private fern',
      description: 'Private',
      species: '',
    });
    const otherType = (
      await db('measurement_types')
        .insert({
          id: randomUUID(),
          user_id: otherId,
          key: 'private_type',
          label: 'Private',
          data_type: 'numeric',
          is_system: false,
        })
        .returning('*')
    )[0];
    expect((await agent.get(`/api/plants/${otherPlant.id}`)).status).toBe(404);
    expect((await agent.get(`/api/plants/${otherPlant.id}/comments`)).status).toBe(404);
    expect((await post(`/plants/${plant.id}/move`, { space_id: otherSpace.id })).status).toBe(404);
    expect(
      (
        await post(`/plants/${plant.id}/measurements`, {
          measurement_type_id: otherType.id,
          value: 10,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await post('/alerts', {
          name: 'Bad target',
          measurement_type_id: soil.id,
          target_type: 'plant',
          target_id: otherPlant.id,
          condition: 'lt',
          threshold_value: 20,
        })
      ).status,
    ).toBe(404);
  });
});
describe('Plant records and temporal behavior', () => {
  it('preserves omitted fields in partial updates', async () => {
    await patch(`/plants/${plant.id}`, { species: 'Nephrolepis exaltata' });
    await patch(`/plants/${plant.id}`, { main_photo_id: null });
    expect((await agent.get(`/api/plants/${plant.id}`)).body.species).toBe('Nephrolepis exaltata');
    await patch(`/spaces/${space.id}`, { name: 'New room name' });
    expect((await agent.get(`/api/spaces/${space.id}`)).body.description).toBe('By the window');
  });
  it('validates typed values and round-trips custom boolean/event types', async () => {
    expect(
      (
        await post(`/plants/${plant.id}/measurements`, {
          measurement_type_id: soil.id,
          value: true,
        })
      ).status,
    ).toBe(400);
    const boolean = (
      await post('/measurement-types', {
        key: 'has_pests',
        label: 'Has pests',
        data_type: 'boolean',
      })
    ).body;
    const event = await db('measurement_types').where({ key: 'watering', is_system: true }).first();
    expect(
      (
        await post(`/plants/${plant.id}/measurements`, {
          measurement_type_id: boolean.id,
          value: false,
        })
      ).body.value,
    ).toBe(false);
    expect(
      (
        await post(`/plants/${plant.id}/measurements`, {
          measurement_type_id: event.id,
          value: null,
        })
      ).body.value,
    ).toBeNull();
    expect((await agent.get(`/api/plants/${plant.id}/measurements`)).body.total).toBe(2);
  });
  it('blocks occupied space deletion, moves atomically and retains archived history', async () => {
    expect((await remove(`/spaces/${space.id}`)).status).toBe(409);
    const destination = (await post('/spaces', { name: 'Balcony' })).body;
    expect((await post(`/plants/${plant.id}/move`, { space_id: destination.id })).status).toBe(200);
    const history = (await agent.get(`/api/plants/${plant.id}/space-history`)).body.items;
    expect(history).toHaveLength(2);
    expect(history.filter((h: any) => !h.moved_out_at)).toHaveLength(1);
    expect(new Date(history[0].moved_in_at).toISOString()).toBe(
      new Date(history[1].moved_out_at).toISOString(),
    );
    expect((await remove(`/spaces/${space.id}`)).status).toBe(204);
    expect(
      (await agent.get(`/api/plants/${plant.id}/space-history`)).body.items.some(
        (h: any) => h.space_name === 'Living room',
      ),
    ).toBe(true);
  });
  it('uses exact move boundaries for delayed space readings and deduplicates fan-out', async () => {
    const destination = (await post('/spaces', { name: 'Balcony' })).body;
    await movePlant(userId, plant.id, destination.id);
    await db('plant_space_history')
      .where({ plant_id: plant.id, space_id: space.id })
      .update({ moved_in_at: '2026-01-01T00:00:00Z', moved_out_at: '2026-01-02T00:00:00Z' });
    await db('plant_space_history')
      .where({ plant_id: plant.id, space_id: destination.id })
      .update({ moved_in_at: '2026-01-02T00:00:00Z' });
    const companion = await createPlant(userId, {
      space_id: space.id,
      title: 'Pothos',
      description: 'Companion',
      species: '',
    });
    await db('plant_space_history')
      .where({ plant_id: companion.id })
      .update({ moved_in_at: '2026-01-01T00:00:00Z' });
    const version = randomUUID();
    await db('integrations').insert({
      id: randomUUID(),
      user_id: userId,
      region: 'eu',
      version,
      credentials_encrypted: encrypt({}),
    });
    const sensor = (
      await post('/sensors', {
        name: 'Room moisture',
        external_id: 'fixture',
        status_code: 'humidity',
        scale: 0,
        measurement_type_id: soil.id,
        target_type: 'space',
        target_id: space.id,
      })
    ).body;
    const base = {
      sensor_id: sensor.id,
      sensor_version: sensor.version,
      integration_version: version,
      target_type: 'space' as const,
      target_id: space.id,
      value: 25,
      raw_payload: { humidity: 25 },
    };
    expect(
      await ingestObservation({
        ...base,
        recorded_at: '2026-01-01T23:59:59Z',
        ingestion_key: 'before',
      }),
    ).toMatchObject({ plants: 2 });
    expect(
      await ingestObservation({
        ...base,
        recorded_at: '2026-01-02T00:00:00Z',
        ingestion_key: 'boundary',
      }),
    ).toMatchObject({ plants: 1 });
    expect(
      await ingestObservation({
        ...base,
        recorded_at: '2026-01-02T00:00:01Z',
        ingestion_key: 'after',
      }),
    ).toMatchObject({ plants: 1 });
    const repeated = await Promise.all([
      ingestObservation({ ...base, recorded_at: '2026-01-01T23:59:59Z', ingestion_key: 'before' }),
      ingestObservation({ ...base, recorded_at: '2026-01-01T23:59:59Z', ingestion_key: 'before' }),
    ]);
    expect(repeated).toEqual([{ duplicate: true }, { duplicate: true }]);
    expect(
      Number(
        (await db('plant_measurements').where({ plant_id: plant.id }).count('* as n').first())?.n,
      ),
    ).toBe(1);
  });
  it('creates, edits, pages and removes comments', async () => {
    const comment = (await post(`/plants/${plant.id}/comments`, { content: 'A new leaf today.' }))
      .body;
    expect(
      (await patch(`/plants/${plant.id}/comments/${comment.id}`, { content: 'Two new leaves.' }))
        .body.content,
    ).toBe('Two new leaves.');
    expect((await agent.get(`/api/plants/${plant.id}/comments?page_size=1`)).body.total).toBe(1);
    expect((await remove(`/plants/${plant.id}/comments/${comment.id}`)).status).toBe(204);
  });
  it('decodes images, protects downloads, selects main photos and cleans derivatives', async () => {
    const bytes = await sharp({
      create: { width: 16, height: 16, channels: 3, background: '#259a40' },
    })
      .png()
      .toBuffer();
    const photo = (
      await agent
        .post(`/api/plants/${plant.id}/photos`)
        .set('X-CSRF-Token', csrf)
        .attach('file', bytes, 'leaf.png')
        .field('caption', 'First leaf')
    ).body;
    expect(photo.id).toBeTruthy();
    const download = await agent.get(photo.url);
    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toContain('image/webp');
    expect((await request(app).get(photo.url)).status).toBe(401);
    const otherId = randomUUID();
    await db('users').insert({
      id: otherId,
      name: 'Photo outsider',
      email: 'photo-outsider@example.com',
      password_hash: await hashPassword(password),
    });
    const outsider = await signedAgent();
    await outsider.a
      .post('/api/auth/login')
      .set('X-CSRF-Token', outsider.token)
      .send({ email: 'photo-outsider@example.com', password });
    expect((await outsider.a.get(photo.url)).status).toBe(404);
    const otherPlant = await createPlant(userId, {
      space_id: space.id,
      title: 'Other plant',
      description: 'Another journal',
      species: '',
    });
    expect((await patch(`/plants/${otherPlant.id}`, { main_photo_id: photo.id })).status).toBe(404);
    const row = await db('plant_photos').where({ id: photo.id }).first();
    expect(existsSync(path.join(config.storage, row.path))).toBe(true);
    expect((await agent.get(`/api/plants/${plant.id}`)).body.main_photo_id).toBe(photo.id);
    expect((await remove(`/plants/${plant.id}/photos/${photo.id}`)).status).toBe(204);
    expect(existsSync(path.join(config.storage, row.path))).toBe(false);
    expect(existsSync(path.join(config.storage, row.thumbnail_path))).toBe(false);
    expect(
      (
        await agent
          .post(`/api/plants/${plant.id}/photos`)
          .set('X-CSRF-Token', csrf)
          .attach('file', Buffer.from('<svg/>'), 'invalid.svg')
      ).status,
    ).toBe(400);
    expect(
      (
        await agent
          .post(`/api/plants/${plant.id}/photos`)
          .set('X-CSRF-Token', csrf)
          .attach('file', Buffer.alloc(10 * 1024 * 1024 + 1), 'too-large.png')
      ).status,
    ).toBe(413);
  });
});
describe('Alerts, monitoring and polling', () => {
  it('deduplicates, recovers, retriggers and ignores backdated unhealthy values', async () => {
    const rule = (
      await post('/alerts', {
        name: 'Dry soil',
        measurement_type_id: soil.id,
        target_type: 'plant',
        target_id: plant.id,
        condition: 'lt',
        threshold_value: 20,
      })
    ).body;
    const reading = (value: number, day: number) =>
      post(`/plants/${plant.id}/measurements`, {
        measurement_type_id: soil.id,
        value,
        recorded_at: `2026-01-${String(day).padStart(2, '0')}T12:00:00Z`,
      });
    await reading(10, 2);
    await reading(12, 3);
    expect((await agent.get('/api/alerts/events?status=active')).body.total).toBe(1);
    await reading(30, 4);
    expect((await agent.get('/api/alerts/events?status=active')).body.total).toBe(0);
    await reading(10, 1);
    expect((await agent.get('/api/alerts/events?status=active')).body.total).toBe(0);
    await reading(10, 5);
    const active = (await agent.get('/api/alerts/events?status=active')).body.items[0];
    expect(active).toBeTruthy();
    await patch(`/alerts/events/${active.id}/resolve`, {});
    await reading(9, 6);
    expect((await agent.get('/api/alerts/events?status=active')).body.total).toBe(1);
    expect((await agent.get('/api/alerts/events')).body.total).toBe(3);
    expect((await patch(`/alerts/${rule.id}`, { is_active: false })).status).toBe(200);
    expect((await agent.get('/api/alerts/events?status=active')).body.total).toBe(0);
  });
  it('aggregates numeric readings without mixing events and checks date ranges', async () => {
    await post(`/plants/${plant.id}/measurements`, {
      measurement_type_id: soil.id,
      value: 20,
      recorded_at: '2026-01-01T12:00:00Z',
    });
    await post(`/plants/${plant.id}/measurements`, {
      measurement_type_id: soil.id,
      value: 40,
      recorded_at: '2026-01-01T13:00:00Z',
    });
    const water = await db('measurement_types').where({ key: 'watering', is_system: true }).first();
    await post(`/plants/${plant.id}/measurements`, {
      measurement_type_id: water.id,
      value: null,
      recorded_at: '2026-01-01T14:00:00Z',
    });
    const chart = await agent.get(
      `/api/monitoring/charts?plant_id=${plant.id}&measurement_type=${soil.id}&from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z`,
    );
    expect(chart.status).toBe(200);
    expect(chart.body.points[0]).toMatchObject({ average: 30, minimum: 20, maximum: 40, count: 2 });
    expect(chart.body.events).toHaveLength(1);
    expect((await agent.get('/api/monitoring/charts?from=2020-01-01T00:00:00Z')).status).toBe(400);
  });
  it('polls a fixture provider, preserves targets, handles offline devices and rejects stale assignments', async () => {
    const integrationId = randomUUID(),
      version = randomUUID();
    await db('integrations').insert({
      id: integrationId,
      user_id: userId,
      region: 'eu',
      version,
      credentials_encrypted: encrypt({
        client_id: 'fixture',
        client_secret: 'fixture',
        uid: 'fixture',
        region: 'eu',
      }),
    });
    const sensor = (
      await post('/sensors', {
        name: 'Fixture',
        external_id: 'device',
        status_code: 'humidity',
        scale: 1,
        measurement_type_id: soil.id,
        target_type: 'plant',
        target_id: plant.id,
      })
    ).body;
    let offline = false;
    const fixture = (async (input: any) => {
      const url = String(input);
      return Response.json({
        success: true,
        result: url.includes('/token?')
          ? { access_token: 'access', refresh_token: 'refresh', expire_time: 3600 }
          : url.endsWith('/status')
            ? [{ code: 'humidity', value: 234 }]
            : [{ id: 'device', online: !offline }],
      });
    }) as typeof fetch;
    await pollIntegration(integrationId, version, 'slot-1', fixture);
    await pollIntegration(integrationId, version, 'slot-1', fixture);
    expect(await db('sensor_readings').where({ sensor_id: sensor.id })).toHaveLength(1);
    expect(
      (await db('plant_measurements').where({ plant_id: plant.id }).first()).numeric_value,
    ).toBe(23.4);
    offline = true;
    await pollIntegration(integrationId, version, 'slot-2', fixture);
    expect((await db('integrations').where({ id: integrationId }).first()).last_error).toContain(
      'offline',
    );
    await patch(`/sensors/${sensor.id}`, { is_active: false });
    expect(
      await ingestObservation({
        sensor_id: sensor.id,
        sensor_version: sensor.version,
        integration_version: version,
        target_type: 'plant',
        target_id: plant.id,
        value: 1,
        recorded_at: new Date().toISOString(),
        ingestion_key: 'late',
        raw_payload: {},
      }),
    ).toEqual({ ignored: true });
  });
});
