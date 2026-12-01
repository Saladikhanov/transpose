import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

/** The typed database client. */
export type Database = PostgresJsDatabase<typeof schema>;

/** Opens a connection pool. Call `close` when the process stops. */
export function createDatabase(url: string): { db: Database; close: () => Promise<void> } {
  const client = postgres(url, { max: 10 });
  return { db: drizzle(client, { schema }), close: () => client.end() };
}
