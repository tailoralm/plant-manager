import { db } from './index.js';
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
export async function migrate() {
  const directory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
  const extension = import.meta.url.endsWith('.ts') ? '.ts' : '.js';
  await db.migrate.latest({
    migrationSource: {
      getMigrations: async () =>
        (await readdir(directory)).filter((file) => file.endsWith(extension)).sort(),
      // Keep migration identifiers stable between tsx development and compiled production.
      getMigrationName: (file: string) => file.replace(/\.(ts|js)$/, '.ts'),
      getMigration: (file: string) => import(pathToFileURL(path.join(directory, file)).href),
    },
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    await migrate();
    console.log('Database migrations completed.');
  } finally {
    await db.destroy();
  }
}
