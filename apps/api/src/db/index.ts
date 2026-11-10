import knex, { type Knex } from 'knex';
import { config } from '../config.js';
export const db = knex({ client: 'pg', connection: config.databaseUrl, pool: { min: 0, max: 12 } });
export type Database = Knex | Knex.Transaction;
export const timestamps = (table: Knex.CreateTableBuilder) => table.timestamps(true, true);
