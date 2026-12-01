import type { z } from 'zod';

/** The providers this project supports. `anthropic` comes in week 4 (plan 004, question 6). */
export type ProviderName = 'fake' | 'google';

/** An image to send with the prompt. */
export interface ImageInput {
  readonly data: Uint8Array;
  readonly mimeType: string;
}

/** A function that the model can call during a request. `execute` runs in our process. */
export interface ToolDefinition {
  readonly description: string;
  readonly inputSchema: z.ZodType;
  readonly execute: (input: unknown) => unknown;
}

/**
 * One request for JSON.
 * With `schema`, the provider asks the model for an object that matches it.
 * Without `schema`, the provider asks for JSON text, and tools are allowed. The model reads the result of each tool call and answers with JSON.
 * Tools and `schema` do not go together: the combination gave unusable answers in the spike (plan 005, PR B).
 */
export interface StructuredRequest {
  readonly step: string;
  readonly model: string;
  readonly system: string;
  readonly prompt: string;
  readonly image?: ImageInput;
  readonly schema?: z.ZodType;
  readonly tools?: Readonly<Record<string, ToolDefinition>>;
  readonly maxSteps?: number;
  readonly maxOutputTokens: number;
  readonly signal: AbortSignal;
}

/** Token counts. A provider that does not report a count gives `null`. */
export interface Usage {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
}

/** One thing that happens during a request: the answer grows, or the model calls a tool. */
export type StreamItem =
  | { readonly type: 'partial'; readonly value: unknown }
  | { readonly type: 'tool-call'; readonly name: string; readonly input: unknown };

/**
 * A running request. `items` gives what happens, in order; `result` resolves when the answer is complete.
 * Read `items` to the end before you await `result`.
 */
export interface StructuredStream {
  readonly items: AsyncIterable<StreamItem>;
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
