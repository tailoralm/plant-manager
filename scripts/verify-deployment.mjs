// This destructive test is restricted to its own disposable Compose project.
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
if (process.env.VERIFY_DISPOSABLE_DEPLOYMENT !== 'true')
  throw new Error(
    'Set VERIFY_DISPOSABLE_DEPLOYMENT=true to test an isolated temporary deployment.',
  );
const project = 'plant-manager-verification';
const environment = {
  ...process.env,
  COMPOSE_PROJECT_NAME: project,
  APP_PORT: '18080',
  APP_ORIGIN: 'http://localhost:18080',
};
const run = (command, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve(output) : reject(new Error(`${command} ${args[0]} failed: ${output}`)),
    );
  });
const compose = (...args) => run('docker', ['compose', '-p', project, ...args]);
const base = 'http://127.0.0.1:18080';
const cookies = new Map();
let csrf = '';
async function api(route, method = 'GET', body) {
  const headers = {
    Origin: environment.APP_ORIGIN,
    Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join(';'),
    'X-CSRF-Token': csrf,
  };
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + route, {
    method,
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0],
      index = pair.indexOf('=');
    cookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
  if (!response.ok)
    throw new Error(`${method} ${route} returned ${response.status}: ${await response.text()}`);
  if (route.startsWith('/static/')) return Buffer.from(await response.arrayBuffer());
  return response.status === 204 ? null : response.json();
}
async function healthy() {
  for (let count = 0; count < 60; count++) {
    try {
      if ((await fetch(base + '/api/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('The app did not become healthy.');
}
const backupRoot = await mkdtemp('/tmp/plant-manager-ops-');
try {
  await compose('up', '-d', '--no-build', '--wait');
  await healthy();
  const status = await api('/api/auth/status');
  assert.equal(status.registration_open, true);
  csrf = status.csrf_token;
  await api('/api/auth/register', 'POST', {
    name: 'Deployment verification',
    email: 'deployment@example.test',
    password: randomBytes(24).toString('hex'),
  });
  const space = await api('/api/spaces', 'POST', { name: 'Verification room' });
  const plant = await api('/api/plants', 'POST', {
    title: 'Persistence fern',
    description: 'Checks database and photo restoration.',
    species: 'Nephrolepis exaltata',
    space_id: space.id,
  });
  const types = await api('/api/measurement-types');
  const soil = types.items.find((type) => type.key === 'soil_humidity');
  await api(`/api/plants/${plant.id}/measurements`, 'POST', {
    measurement_type_id: soil.id,
    value: 34,
  });
  const bytes = await sharp({
    create: { width: 30, height: 30, channels: 3, background: '#317c49' },
  })
    .png()
    .toBuffer();
  const body = new FormData();
  body.append('file', new Blob([bytes], { type: 'image/png' }), 'fern.png');
  body.append('caption', 'Restore verification');
  const photo = await api(`/api/plants/${plant.id}/photos`, 'POST', body);
  const digest = (buffer) => createHash('sha256').update(buffer).digest('hex');
  const originalHash = digest(await api(photo.url));
  await compose('restart', 'app', 'worker');
  await healthy();
  assert.equal((await api(`/api/plants/${plant.id}`)).title, 'Persistence fern');
  assert.equal(digest(await api(photo.url)), originalHash);
  console.log('PASS: app/worker restart preserves plant records and photo bytes.');
  await run('sh', ['scripts/backup.sh', backupRoot]);
  const backupDir = backupRoot + '/' + (await readdir(backupRoot))[0];
  await healthy();
  await api(`/api/plants/${plant.id}`, 'PATCH', { title: 'Temporary changed title' });
  await api(`/api/plants/${plant.id}/photos/${photo.id}`, 'DELETE');
  assert.equal((await api(`/api/plants/${plant.id}/photos`)).total, 0);
  await run('sh', ['scripts/restore.sh', backupDir]);
  await healthy();
  const restored = await api(`/api/plants/${plant.id}`);
  assert.equal(restored.title, 'Persistence fern');
  assert.equal(restored.species, 'Nephrolepis exaltata');
  assert.equal(restored.latest_measurements[0].value, 34);
  assert.equal(digest(await api(photo.url)), originalHash);
  console.log('PASS: backup/restore reverses record changes and restores deleted photo bytes.');
  const html = await (await fetch(base)).text();
  assert(!html.includes('onload='));
  const stylesheet = html.match(/href="(styles-[^"]+\.css)"/)[1];
  const css = await fetch(base + '/' + stylesheet);
  assert(css.ok);
  assert((await css.text()).includes('.garden-banner'));
  console.log('PASS: production HTML and stylesheet load under the configured CSP.');
  const states = await compose('ps', '--format', 'json');
  console.log('PASS: clean Compose startup, migrations, and health checks.');
} finally {
  await compose('down', '-v', '--remove-orphans');
  await rm(backupRoot, { recursive: true, force: true });
}
