import type { AiCallRecord, TraceSink } from '@transpose/ai';
import { aiCalls, type Database } from '@transpose/db';
import { eq } from 'drizzle-orm';

/** Writes trace rows to `ai_calls`. `cost_usd` is a Postgres numeric, so it is stored as a string. */
export class PostgresTraceSink implements TraceSink {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  async record(row: AiCallRecord): Promise<void> {
    await this.db
      .insert(aiCalls)
      .values({ ...row, costUsd: row.costUsd === null ? null : String(row.costUsd) });
  }

  async markFallback(id: string): Promise<void> {
    await this.db.update(aiCalls).set({ fallback: true }).where(eq(aiCalls.id, id));
  }
}
