import type { z } from 'zod';

/** The providers this project supports. `anthropic` comes in week 4 (plan 004, question 6). */
export type ProviderName = 'fake' | 'google';

/** An image to send with the prompt. */
export interface ImageInput {
  readonly data: Uint8Array;
  readonly mimeType: string;
}

/**
 * A function that the model can call during a request. `execute` runs in our process.
 * Make one with {@link defineTool}, so `execute` gets a checked input.
 *
 * What providers do, the same for all of them:
 * - A call to an unknown tool, or with input that does not match `inputSchema`, does not run. The model gets an error text and the call is not counted or shown.
 * - A tool that throws does not stop the request. The model gets `{ error: <message> }`, and the call is counted.
 * - `signal` ends when the request is cancelled or times out. A long tool must stop then.
 */
export interface ToolDefinition {
  readonly description: string;
  readonly inputSchema: z.ZodType;
  readonly execute: (input: unknown, signal: AbortSignal) => unknown;
}

/** Makes a tool whose `execute` gets its input already checked against `inputSchema`, with the right type. */
export function defineTool<Input>(definition: {
  readonly description: string;
  readonly inputSchema: z.ZodType<Input>;
  readonly execute: (input: Input, signal: AbortSignal) => unknown;
}): ToolDefinition {
  return {
    description: definition.description,
    inputSchema: definition.inputSchema,
    execute: (input, signal) => definition.execute(definition.inputSchema.parse(input), signal),
  };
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

/**
 * One thing that happens during a request: the answer grows, or the model calls a tool.
 * With a schema, a partial value is an object that may be incomplete. In JSON text mode it is a plain object
 * (never a string, array or null), made from the text so far; its last values may be cut.
 */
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
