import { db } from '../db/index.js';
import { TuyaClient, mapStatus } from './tuya.js';
import { decrypt, encrypt } from './crypto.js';
import { ingestObservation } from './measurements.js';
import { HttpError } from '../errors.js';
export async function pollIntegration(
  integrationId: string,
  version: string,
  slot: string,
  request: typeof fetch = fetch,
) {
  const integration = await db('integrations').where({ id: integrationId, version }).first();
  if (!integration) return;
  const client = new TuyaClient(
    decrypt(integration.credentials_encrypted),
    request,
    async (credentials) => {
      await db('integrations')
        .where({ id: integrationId, version })
        .update({ credentials_encrypted: encrypt(credentials), updated_at: new Date() });
    },
  );
  await db('integrations')
    .where({ id: integrationId, version })
    .update({ last_poll_at: new Date() });
  try {
    const sensors = await db('sensors')
      .where({ user_id: integration.user_id, is_active: true })
      .whereNull('deleted_at')
      .orderBy('id');
    const devices = await client.devices();
    const offline: string[] = [];
    for (const deviceId of [...new Set(sensors.map((s) => s.external_id))]) {
      const device = devices.find((d: any) => d.id === deviceId);
      if (!device || device.online === false) {
        offline.push(deviceId);
        continue;
      }
      const status = await client.status(deviceId);
      const observedAt = new Date().toISOString();
      for (const sensor of sensors.filter((s) => s.external_id === deviceId))
        await ingestObservation({
          sensor_id: sensor.id,
          sensor_version: sensor.version,
          integration_version: version,
          target_type: sensor.plant_id ? 'plant' : 'space',
          target_id: sensor.plant_id ?? sensor.space_id,
          value: mapStatus(status, sensor.status_code, sensor.scale),
          recorded_at: observedAt,
          ingestion_key: `${slot}:${sensor.version}`,
          raw_payload: status,
        });
    }
    await db('integrations')
      .where({ id: integrationId, version })
      .update({
        last_success_at: new Date(),
        last_error: offline.length
          ? `${offline.length} configured device(s) are offline or unavailable.`
          : null,
      });
  } catch (e) {
    const message =
      e instanceof HttpError ? e.message : 'Sensor polling failed. Check the integration settings.';
    await db('integrations').where({ id: integrationId, version }).update({ last_error: message });
    throw e;
  }
}
