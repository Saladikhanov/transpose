import { randomUUID } from 'node:crypto';
import { costOf } from './prices.ts';
import { statusCodeOf, type AiProvider, type StructuredRequest, type Usage } from './provider.ts';
import type { CallStatus, TraceSink } from './trace.ts';

/** What the trace row says about the call, besides what the run measures. */
export interface TraceInfo {
  readonly step: string;
  readonly screenId: string | null;
  readonly promptName: string;
  readonly promptVersion: string;
  readonly repairs?: number;
}

/** Options of {@link runStructured}. */
export interface RunOptions {
  readonly provider: AiProvider;
  readonly request: Omit<StructuredRequest, 'signal'>;
  readonly trace: TraceInfo;
  readonly sink: TraceSink;
  readonly signal: AbortSignal;
  readonly timeoutMs: number;
  readonly retryDelaysMs?: readonly number[];
}

/** What a run yields: the object as it grows, a retry notice, and the final result. */
export type RunEvent =
  | { readonly type: 'partial'; readonly value: unknown }
  | {
      readonly type: 'retry';
      readonly attempt: number;
      readonly delayMs: number;
      readonly statusCode: number | undefined;
    }
  | {
      readonly type: 'result';
      readonly callId: string;
      readonly object: unknown;
      readonly usage: Usage;
      readonly costUsd: number | null;
      readonly latencyMs: number;
    };

/** A failed AI call. `status` says why; `retryable` says whether the person can try again. */
export class AiCallError extends Error {
  readonly status: Exclude<CallStatus, 'ok'>;
  readonly retryable: boolean;

  constructor(status: Exclude<CallStatus, 'ok'>, retryable: boolean, message: string) {
    super(message);
    this.name = 'AiCallError';
    this.status = status;
    this.retryable = retryable;
  }
}

/** HTTP statuses that mean "busy, try again later" (plan 004, question 1). */
const RETRYABLE = new Set([429, 503]);

/** The default waits before retry 1 and retry 2 (plan 004, question 1). */
export const DEFAULT_RETRY_DELAYS_MS: readonly number[] = [1000, 4000];

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason as Error);
      },
      { once: true },
    );
  });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs one structured model call with a timeout, cancellation and retries, and writes one trace row.
 * A retry happens only on 429 or 503 and only before the first partial, so the person never sees output twice.
 * Stopping the iteration (for example when the client disconnects) cancels the model call.
 */
export async function* runStructured(options: RunOptions): AsyncGenerator<RunEvent> {
  const { provider, request, trace, sink, timeoutMs } = options;
  const delays = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const stop = new AbortController();
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([options.signal, timeout, stop.signal]);
  const id = randomUUID();
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);

  let firstTokenMs: number | null = null;
  let retries = 0;
  let usage: Usage = { inputTokens: null, outputTokens: null };
  let status: CallStatus = 'cancelled';
  let errorMessage: string | null = null;

  try {
    for (let attempt = 0; ; attempt += 1) {
      let gotPartial = false;
      try {
        const stream = provider.streamStructured({ ...request, signal });
        for await (const value of stream.partials) {
          gotPartial = true;
          firstTokenMs ??= elapsed();
          yield { type: 'partial', value };
        }
        const result = await stream.result;
        usage = result.usage;
        status = 'ok';
        yield {
          type: 'result',
          callId: id,
          object: result.object,
          usage,
          costUsd: costOf(provider.name, request.model, usage),
          latencyMs: elapsed(),
        };
        return;
      } catch (error) {
        const statusCode = statusCodeOf(error);
        const delay = delays[attempt];
        const canRetry =
          !signal.aborted &&
          !gotPartial &&
          delay !== undefined &&
          statusCode !== undefined &&
          RETRYABLE.has(statusCode);
        if (!canRetry) throw error;
        retries += 1;
        yield { type: 'retry', attempt: retries, delayMs: delay, statusCode };
        await wait(delay, signal);
      }
    }
  } catch (error) {
    if (options.signal.aborted) {
      status = 'cancelled';
      throw new AiCallError('cancelled', true, 'The request was cancelled.');
    }
    if (timeout.aborted) {
      status = 'timeout';
      errorMessage = `No complete answer after ${String(timeoutMs)} ms.`;
      throw new AiCallError('timeout', true, errorMessage);
    }
    status = 'error';
    errorMessage = messageOf(error);
    const statusCode = statusCodeOf(error);
    throw new AiCallError('error', statusCode !== undefined && RETRYABLE.has(statusCode), errorMessage);
  } finally {
    if (status === 'cancelled') stop.abort();
    try {
      await sink.record({
        id,
        step: trace.step,
        screenId: trace.screenId,
        provider: provider.name,
        model: request.model,
        promptName: trace.promptName,
        promptVersion: trace.promptVersion,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        costUsd: costOf(provider.name, request.model, usage),
        latencyMs: elapsed(),
        firstTokenMs,
        status,
        errorMessage,
        repairs: trace.repairs ?? 0,
        retries,
        fallback: false,
      });
    } catch (error) {
      console.error(`Could not record AI call ${id}.`, error);
    }
  }
}
