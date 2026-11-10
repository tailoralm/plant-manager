import { stdin, stdout } from 'node:process';
import { db } from './db/index.js';
import { hashPassword } from './services/crypto.js';
import { createPlant } from './services/plants.js';
import { manualMeasurement } from './services/measurements.js';
import { randomUUID } from 'node:crypto';
async function hiddenPassword() {
  if (!stdin.isTTY) throw new Error('Use an interactive terminal for password recovery.');
  stdout.write('New password (10+ characters): ');
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise<string>((resolve, reject) => {
    let value = '';
    const handler = (chunk: Buffer) => {
      for (const char of chunk.toString()) {
        if (char === '\u0003') {
          stdin.setRawMode(false);
          stdin.off('data', handler);
          reject(new Error('Cancelled.'));
          return;
        }
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.off('data', handler);
          stdin.pause();
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u007f') {
          value = value.slice(0, -1);
        } else value += char;
      }
    };
    stdin.on('data', handler);
  });
}
try {
  const command = process.argv[2],
    email = process.argv[process.argv.indexOf('--email') + 1];
  if (!process.argv.includes('--email'))
    throw new Error('Provide --email for an existing account.');
  const user = await db('users').where({ email: email.toLowerCase() }).first();
  if (!user) throw new Error('Account not found.');
  if (command === 'reset-password') {
    const password = await hiddenPassword();
    if (password.length < 10) throw new Error('Password must contain at least 10 characters.');
    await db.transaction(async (tx) => {
      await tx('users')
        .where({ id: user.id })
        .update({ password_hash: await hashPassword(password), updated_at: new Date() });
      await tx('refresh_sessions').where({ user_id: user.id }).update({ revoked_at: new Date() });
    });
    console.log('Password changed and sessions revoked.');
  } else if (command === 'demo') {
    if (await db('plants').where({ user_id: user.id }).first())
      throw new Error('Demo seeding requires an empty plant collection.');
    const spaces = await db('spaces')
      .insert([
        {
          id: randomUUID(),
          user_id: user.id,
          name: 'Living room',
          description: 'Bright indirect light by the south-facing window.',
        },
        {
          id: randomUUID(),
          user_id: user.id,
          name: 'Balcony',
          description: 'A sheltered outdoor corner.',
        },
      ])
      .returning('*');
    const soil = await db('measurement_types')
      .where({ key: 'soil_humidity', is_system: true })
      .first();
    for (const [index, title] of ['Boston fern', 'Monstera deliciosa', 'Golden pothos'].entries()) {
      const plant = await createPlant(user.id, {
        space_id: spaces[index === 2 ? 1 : 0].id,
        title,
        description: 'A growing part of the home collection.',
        species: index === 0 ? 'Nephrolepis exaltata' : '',
      });
      for (let day = 6; day >= 0; day--)
        await manualMeasurement(user.id, plant.id, {
          measurement_type_id: soil.id,
          value: 35 + index * 9 + day * 2,
          recorded_at: new Date(Date.now() - day * 86400000).toISOString(),
        });
    }
    console.log('Optional demo collection created.');
  } else throw new Error('Use demo or reset-password.');
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
