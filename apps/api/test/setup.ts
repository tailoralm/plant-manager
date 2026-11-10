import { config } from 'dotenv';
config({ quiet: true });
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://plant:plant@localhost:5432/plant_manager_test';
if (!new URL(process.env.DATABASE_URL).pathname.includes('test'))
  throw new Error('Integration tests require a disposable database with test in its name.');
process.env.JWT_SECRET ??= 'test-jwt-secret-with-at-least-thirty-two-characters';
process.env.CSRF_SECRET ??= 'test-csrf-secret-with-at-least-thirty-two-characters';
process.env.ENCRYPTION_KEY ??= 'ab'.repeat(32);
process.env.STORAGE_DIR = '/tmp/plant-manager-test-uploads';
