import { defineConfig, devices } from '@playwright/test';
import { config } from 'dotenv';
config({ quiet: true });
const database =
  process.env.E2E_DATABASE_URL ?? 'postgresql://plant:plant@localhost:5432/plant_manager_e2e';
if (!new URL(database).pathname.includes('e2e') && !new URL(database).pathname.includes('test'))
  throw new Error('Browser tests require a disposable test/e2e database.');
process.env.E2E_DATABASE_URL = database;
const baseURL = 'http://127.0.0.1:8787';
export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 10000 },
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } },
    },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'node --import tsx apps/api/src/db/migrate.ts && node apps/api/dist/server.js',
    url: baseURL + '/api/health',
    timeout: 30000,
    reuseExistingServer: false,
    env: {
      ...process.env,
      DATABASE_URL: database,
      PORT: '8787',
      APP_ORIGIN: baseURL,
      STORAGE_DIR: '/tmp/plant-manager-e2e-uploads',
      NODE_ENV: 'test',
      ALLOW_REGISTRATION: 'false',
    },
  },
});
