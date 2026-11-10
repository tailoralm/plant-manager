import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
if (!existsSync('.env')) writeFileSync('.env', readFileSync('.env.example'));
let env = readFileSync('.env', 'utf8');
for (const key of ['JWT_SECRET', 'CSRF_SECRET', 'ENCRYPTION_KEY']) {
  const pattern = new RegExp(`^${key}=$`, 'm');
  env = env.replace(pattern, `${key}=${randomBytes(32).toString('hex')}`);
}
writeFileSync('.env', env, { mode: 0o600 });
chmodSync('.env', 0o600);
console.log(
  'Environment prepared. Existing keys were preserved; review APP_ORIGIN before starting.',
);
