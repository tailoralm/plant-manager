import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db/index.js';
import { cleanupFiles } from './services/photos.js';
const app = createApp();
const server = app.listen(config.port, '0.0.0.0', () =>
  console.log(
    JSON.stringify({ level: 'info', message: 'Plant Manager is listening.', port: config.port }),
  ),
);
cleanupFiles().catch(() =>
  console.error(JSON.stringify({ level: 'error', message: 'Photo cleanup will be retried.' })),
);
async function stop() {
  server.close(async () => {
    await db.destroy();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
