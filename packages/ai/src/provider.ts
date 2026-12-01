import type { z } from 'zod';

/** The providers this project supports. `anthropic` comes in week 4 (plan 004, question 6). */
export type ProviderName = 'fake' | 'google';

/** An image to send with the prompt. */
export interface ImageInput {
  readonly data: Uint8Array;
  readonly mimeType: string;
}

/** One request for JSON that matches `schema`. */
export interface StructuredRequest {
  readonly model: string;
  readonly system: string;
  readonly prompt: string;
  readonly image?: ImageInput;
  readonly schema: z.ZodType;
  readonly maxOutputTokens: number;
  readonly signal: AbortSignal;
}

/** Token counts. A provider that does not report a count gives `null`. */
export interface Usage {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
}

/**
 * A running request. `partials` gives the object as it grows; `result` resolves when it is complete.
 * Read `partials` to the end before you await `result`.
 */
export interface StructuredStream {
  readonly partials: AsyncIterable<unknown>;
  readonly result: Promise<{ readonly object: unknown; readonly usage: Usage }>;
}

/** The only way code calls a model (rule ai-layer 1). */
export interface AiProvider {
  readonly name: ProviderName;
  streamStructured(request: StructuredRequest): StructuredStream;
}

/** An error from a provider with an HTTP status, for example 503 when the model is busy. */
export class ProviderHttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'ProviderHttpError';
    this.statusCode = statusCode;
  }
}

/** Returns the HTTP status of a provider error, or undefined when it has none. */
export function statusCodeOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) return undefined;
  return typeof error.statusCode === 'number' ? error.statusCode : undefined;
}
