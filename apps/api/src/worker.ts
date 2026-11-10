import { Queue, Worker } from 'bullmq';
import { writeFile } from 'node:fs/promises';
import { config } from './config.js';
import { db } from './db/index.js';
import { pollIntegration } from './services/polling.js';
import { cleanupFiles } from './services/photos.js';
const url = new URL(config.redisUrl);
const connection = {
  host: url.hostname,
  port: Number(url.port || 6379),
  username: url.username || undefined,
  password: url.password || undefined,
  db: Number(url.pathname.slice(1) || 0),
  ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
};
const queue = new Queue('plant-polling', {
  connection,
  defaultJobOptions: {
    attempts: 4,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 7 * 86400 },
  },
});
const worker = new Worker(
  'plant-polling',
  async (job) => {
    await pollIntegration(job.data.integrationId, job.data.version, job.data.slot);
  },
  { connection, concurrency: 2 },
);
worker.on('failed', (job) =>
  console.error(
    JSON.stringify({
      level: 'error',
      message: 'Polling job failed; see integration status.',
      job_id: job?.id,
    }),
  ),
);
worker.on('error', () =>
  console.error(JSON.stringify({ level: 'error', message: 'Polling worker connection failed.' })),
);
queue.on('error', () =>
  console.error(JSON.stringify({ level: 'error', message: 'Polling queue connection failed.' })),
);
let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    const slot = String(Math.floor(Date.now() / (config.pollSeconds * 1000)));
    const integrations = await db('integrations').select('id', 'version');
    for (const integration of integrations)
      await queue.add(
        'poll',
        { integrationId: integration.id, version: integration.version, slot },
        { jobId: `${integration.id}-${integration.version}-${slot}` },
      );
    await cleanupFiles();
    await writeFile('/tmp/plant-manager-heartbeat', String(Date.now()));
  } catch {
    console.error(
      JSON.stringify({ level: 'error', message: 'Polling scheduler unavailable; it will retry.' }),
    );
  } finally {
    running = false;
  }
}
await tick();
const timer = setInterval(tick, 15000);
async function stop() {
  clearInterval(timer);
  await worker.close();
  await queue.close();
  await db.destroy();
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
