import { createHash, createHmac, randomUUID } from 'node:crypto';
import { HttpError } from '../errors.js';
export const regionalHosts: Record<string, string> = {
  eu: 'https://openapi.tuyaeu.com',
  'eu-west': 'https://openapi-weaz.tuyaeu.com',
  us: 'https://openapi.tuyaus.com',
  'us-east': 'https://openapi-ueaz.tuyaus.com',
  cn: 'https://openapi.tuyacn.com',
  in: 'https://openapi.tuyain.com',
};
export interface TuyaCredentials {
  client_id: string;
  client_secret: string;
  uid: string;
  region: string;
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
}
export function canonicalPath(path: string) {
  const url = new URL(path, 'https://example.invalid');
  url.searchParams.sort();
  return url.pathname + (url.searchParams.size ? `?${url.searchParams.toString()}` : '');
}
export function signRequest(
  credentials: TuyaCredentials,
  path: string,
  time: string,
  accessToken = '',
  body = '',
) {
  const canonical = `GET\n${createHash('sha256').update(body).digest('hex')}\n\n${canonicalPath(path)}`;
  return createHmac('sha256', credentials.client_secret)
    .update(credentials.client_id + accessToken + time + canonical)
    .digest('hex')
    .toUpperCase();
}
export class TuyaClient {
  constructor(
    public credentials: TuyaCredentials,
    private request: typeof fetch = fetch,
    private save: (value: TuyaCredentials) => Promise<void> = async () => {},
  ) {
    if (!regionalHosts[credentials.region])
      throw new HttpError(400, 'REGION', 'Choose a supported Tuya region.');
  }
  async call(path: string, token = false, retry = true): Promise<any> {
    if (!token) await this.ensureToken();
    const t = String(Date.now());
    const access = token ? '' : (this.credentials.access_token ?? '');
    let response: Response;
    try {
      response = await this.request(regionalHosts[this.credentials.region] + canonicalPath(path), {
        headers: {
          client_id: this.credentials.client_id,
          access_token: access,
          t,
          sign_method: 'HMAC-SHA256',
          sign: signRequest(this.credentials, path, t, access),
        },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new HttpError(
        502,
        'TUYA_UNAVAILABLE',
        'Tuya could not be reached. Check the connection and retry.',
      );
    }
    if (!response.ok)
      throw new HttpError(
        502,
        'TUYA_UNAVAILABLE',
        `Tuya returned HTTP ${response.status}. Try again later.`,
      );
    const payload = (await response.json()) as any;
    if (!payload.success) {
      if (!token && retry && ['1010', '1011', '1012'].includes(String(payload.code))) {
        this.credentials.expires_at = 0;
        await this.ensureToken();
        return this.call(path, false, false);
      }
      throw new HttpError(
        502,
        'TUYA_PROVIDER',
        `Tuya rejected the request (${String(payload.code).replace(/[^a-zA-Z0-9_-]/g, '')}). Check project permissions, region and credentials.`,
      );
    }
    return payload.result;
  }
  async ensureToken() {
    if (this.credentials.access_token && (this.credentials.expires_at ?? 0) > Date.now() + 60000)
      return;
    let token: any;
    if (this.credentials.refresh_token) {
      try {
        token = await this.call(
          `/v1.0/token/${encodeURIComponent(this.credentials.refresh_token)}`,
          true,
        );
      } catch {
        token = await this.call('/v1.0/token?grant_type=1', true);
      }
    } else token = await this.call('/v1.0/token?grant_type=1', true);
    this.credentials = {
      ...this.credentials,
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      expires_at: Date.now() + Number(token.expire_time) * 1000,
    };
    await this.save(this.credentials);
  }
  async devices() {
    return this.call(`/v1.0/users/${encodeURIComponent(this.credentials.uid)}/devices`);
  }
  async status(deviceId: string) {
    return this.call(`/v1.0/devices/${encodeURIComponent(deviceId)}/status`);
  }
  async specification(deviceId: string) {
    return this.call(`/v1.0/devices/${encodeURIComponent(deviceId)}/specifications`);
  }
}
export function mapStatus(status: any[], code: string, scale: number) {
  const item = status.find((item) => item.code === code);
  if (!item || typeof item.value !== 'number' || !Number.isFinite(item.value))
    throw new HttpError(
      502,
      'TUYA_VALUE',
      `No numeric reading was returned for ${code}. Check the data-point mapping.`,
    );
  return item.value / 10 ** scale;
}
