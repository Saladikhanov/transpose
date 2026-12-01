import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

/** The typed database client. */
export type Database = PostgresJsDatabase<typeof schema>;

/** Opens a connection pool. A connection attempt gives up after 5 s; `close` waits at most 5 s for running queries. */
export function createDatabase(url: string): { db: Database; close: () => Promise<void> } {
  const client = postgres(url, { max: 10, connect_timeout: 5, onnotice: () => undefined });
  return { db: drizzle(client, { schema }), close: () => client.end({ timeout: 5 }) };
}
