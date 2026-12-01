/** How an AI call ended. */
export type CallStatus = 'ok' | 'error' | 'timeout' | 'cancelled';

/** One row of `ai_calls` (rule ai-layer 6). */
export interface AiCallRecord {
  readonly id: string;
  readonly step: string;
  readonly screenId: string | null;
  readonly provider: string;
  readonly model: string;
  readonly promptName: string;
  readonly promptVersion: string;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  readonly latencyMs: number;
  readonly firstTokenMs: number | null;
  readonly status: CallStatus;
  readonly errorMessage: string | null;
  readonly repairs: number;
  readonly retries: number;
  readonly toolCalls: number;
  readonly fallback: boolean;
}

/** Where trace rows go. The API writes them to Postgres; tests keep them in memory. */
export interface TraceSink {
  record(row: AiCallRecord): Promise<void>;
  markFallback(id: string): Promise<void>;
}

/** A sink that keeps rows in an array. For tests. */
export class MemoryTraceSink implements TraceSink {
  readonly rows: AiCallRecord[] = [];

  record(row: AiCallRecord): Promise<void> {
    this.rows.push(row);
    return Promise.resolve();
  }

  markFallback(id: string): Promise<void> {
    const index = this.rows.findIndex((row) => row.id === id);
    const row = this.rows[index];
    if (row !== undefined) this.rows[index] = { ...row, fallback: true };
    return Promise.resolve();
  }
}
