import { describe, it, expect, vi } from 'vitest';
import { createHmac, createHash } from 'node:crypto';
import { compare, validateValue } from '../src/services/measurements.js';
import { TuyaClient, canonicalPath, signRequest, mapStatus } from '../src/services/tuya.js';
import { encrypt, decrypt, hashPassword, verifyPassword } from '../src/services/crypto.js';
const credentials = {
  client_id: 'fixture-client',
  client_secret: 'fixture-secret',
  uid: 'fixture-uid',
  region: 'eu',
};
describe('Typed observations and thresholds', () => {
  it.each([
    ['lt', 19, 20, true],
    ['lte', 20, 20, true],
    ['gt', 21, 20, true],
    ['gte', 20, 20, true],
    ['eq', 20, 20, true],
    ['lt', 21, 20, false],
    ['eq', 19, 20, false],
  ])('%s compares %s against %s', (condition, value, threshold, result) =>
    expect(compare(value as number, condition as string, threshold as number)).toBe(result),
  );
  it('rejects nonfinite or incorrectly typed values', () => {
    expect(() => validateValue('numeric', NaN)).toThrow();
    expect(() => validateValue('numeric', true)).toThrow();
    expect(() => validateValue('boolean', 1)).toThrow();
    expect(() => validateValue('event', 0)).toThrow();
    expect(() => validateValue('event', null)).not.toThrow();
  });
});
describe('Tuya provider fixtures', () => {
  it('sorts canonical parameters and signs token and business requests', () => {
    expect(canonicalPath('/v1.0/example?z=2&a=1')).toBe('/v1.0/example?a=1&z=2');
    const bodyHash = createHash('sha256').update('').digest('hex');
    const expected = createHmac('sha256', credentials.client_secret)
      .update(`fixture-clientaccess1234567890123GET\n${bodyHash}\n\n/v1.0/example?a=1&z=2`)
      .digest('hex')
      .toUpperCase();
    expect(signRequest(credentials, '/v1.0/example?z=2&a=1', '1234567890123', 'access')).toBe(
      expected,
    );
  });
  it('acquires a token, discovers devices and reads/scales numeric status', async () => {
    const calls: string[] = [];
    const fixture = vi.fn(async (url: any) => {
      calls.push(String(url));
      const result = String(url).includes('/token?')
        ? { access_token: 'access', refresh_token: 'refresh', expire_time: 3600 }
        : String(url).endsWith('/status')
          ? [{ code: 'temp_current', value: 234 }]
          : [{ id: 'device-1', online: true, name: 'Room sensor' }];
      return new Response(JSON.stringify({ success: true, result }), { status: 200 });
    }) as typeof fetch;
    const saved = vi.fn(async () => {});
    const client = new TuyaClient({ ...credentials }, fixture, saved);
    expect(await client.devices()).toHaveLength(1);
    expect(mapStatus(await client.status('device-1'), 'temp_current', 1)).toBe(23.4);
    expect(saved).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(3);
    expect(() => mapStatus([{ code: 'temp_current', value: '234' }], 'temp_current', 1)).toThrow();
  });
  it('renews expired tokens and retries authentication failures once', async () => {
    let business = 0;
    const fixture = vi.fn(async (url: any) => {
      const path = String(url);
      const result = path.includes('/token/')
        ? { access_token: 'new-access', refresh_token: 'new-refresh', expire_time: 3600 }
        : [];
      if (path.endsWith('/devices') && business++ === 0)
        return Response.json({ success: false, code: 1010 });
      return Response.json({ success: true, result });
    }) as typeof fetch;
    const client = new TuyaClient(
      { ...credentials, access_token: 'old', refresh_token: 'refresh', expires_at: 0 },
      fixture,
    );
    await client.devices();
    expect(fixture).toHaveBeenCalledTimes(4);
    expect(client.credentials.access_token).toBe('new-access');
  });
  it('rejects arbitrary endpoints and propagates sanitized connection errors', async () => {
    expect(() => new TuyaClient({ ...credentials, region: 'http://localhost' })).toThrow();
    const client = new TuyaClient(
      { ...credentials },
      vi.fn(async () => {
        throw new Error('secret-data');
      }) as typeof fetch,
    );
    await expect(client.devices()).rejects.toThrow('could not be reached');
  });
});
describe('Secret handling', () => {
  it('encrypts with authenticated random nonces', () => {
    const a = encrypt({ secret: 'not-public' }),
      b = encrypt({ secret: 'not-public' });
    expect(a).not.toBe(b);
    expect(decrypt(a)).toEqual({ secret: 'not-public' });
    expect(a).not.toContain('not-public');
    const raw = Buffer.from(a, 'base64');
    raw[raw.length - 1] ^= 1;
    expect(() => decrypt(raw.toString('base64'))).toThrow();
  });
  it('hashes and verifies passwords', async () => {
    const hash = await hashPassword('A long test password');
    expect(await verifyPassword('A long test password', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
  });
});
