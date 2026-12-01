import { createGoogleGenerativeAI } from '@ai-sdk/google';
import {
  NoObjectGeneratedError,
  Output,
  parsePartialJson,
  stepCountIs,
  streamText,
  tool,
  type LanguageModelUsage,
  type ToolSet,
} from 'ai';
import type {
  AiProvider,
  StreamItem,
  StructuredRequest,
  StructuredStream,
  ToolDefinition,
  Usage,
} from './provider.ts';

const DEFAULT_MAX_STEPS = 12;

const toError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)));

const toUsage = (usage: LanguageModelUsage | undefined): Usage => ({
  inputTokens: usage?.inputTokens ?? null,
  outputTokens: usage?.outputTokens ?? null,
});

function parseJson(text: string | undefined): { ok: true; value: unknown } | { ok: false } {
  if (text === undefined) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

/** Removes a Markdown code fence around JSON, which some models add even when told not to. */
function withoutFence(text: string): string {
  return text
    .replace(/^\s*```(?:json)?\s*/, '')
    .replace(/\s*```\s*$/, '')
    .trim();
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function toToolSet(tools: Readonly<Record<string, ToolDefinition>>): ToolSet {
  return Object.fromEntries(
    Object.entries(tools).map(([name, definition]) => [
      name,
      tool({
        description: definition.description,
        inputSchema: definition.inputSchema,
        execute: async (input: unknown, options: { abortSignal?: AbortSignal }) => {
          try {
            return await definition.execute(input, options.abortSignal ?? new AbortController().signal);
          } catch (error) {
            if (options.abortSignal?.aborted === true) throw error;
            console.error(`The tool ${name} failed.`, error);
            return { error: toError(error).message };
          }
        },
      }),
    ]),
  );
}

/** Gemini through the Vercel AI SDK. Used in local development (decision `ai-provider-per-environment`). */
export class GoogleProvider implements AiProvider {
  readonly name = 'google';
  private readonly google;

  constructor(apiKey: string) {
    this.google = createGoogleGenerativeAI({ apiKey });
  }

  streamStructured(request: StructuredRequest): StructuredStream {
    if (request.schema !== undefined && request.tools !== undefined) {
      throw new Error('A request cannot have both a schema and tools. Use tools with JSON text.');
    }
    return request.schema === undefined ? this.streamJsonText(request) : this.streamObject(request);
  }

  private streamObject(request: StructuredRequest): StructuredStream {
    let streamError: unknown;
    const result = streamText({
      model: this.google(request.model),
      instructions: request.system,
      messages: [{ role: 'user', content: contentOf(request) }],
      output: Output.object({ schema: request.schema as NonNullable<StructuredRequest['schema']> }),
      maxOutputTokens: request.maxOutputTokens,
      maxRetries: 0,
      abortSignal: request.signal,
      onError: ({ error }) => {
        streamError = error;
      },
    });

    async function* items(): AsyncGenerator<StreamItem> {
      for await (const value of result.partialOutputStream) yield { type: 'partial', value };
      if (streamError !== undefined) throw toError(streamError);
    }

    const final = (async () => {
      try {
        const [object, usage] = await Promise.all([result.output, result.usage]);
        return { object, usage: toUsage(usage) };
      } catch (error) {
        // Why: the SDK checks the schema itself. JSON that fails it, and text that is not JSON (for example cut off at the token limit), go back to the caller for repair (rule ai-layer 3).
        if (NoObjectGeneratedError.isInstance(error) && error.text !== undefined) {
          const parsed = parseJson(error.text);
          return { object: parsed.ok ? parsed.value : error.text, usage: toUsage(error.usage) };
        }
        throw toError(error);
      }
    })();
    final.catch(() => undefined);

    return { items: items(), result: final };
  }

  private streamJsonText(request: StructuredRequest): StructuredStream {
    let streamError: unknown;
    const result = streamText({
      model: this.google(request.model),
      instructions: request.system,
      messages: [{ role: 'user', content: contentOf(request) }],
      ...(request.tools === undefined
        ? {}
        : { tools: toToolSet(request.tools), stopWhen: stepCountIs(request.maxSteps ?? DEFAULT_MAX_STEPS) }),
      maxOutputTokens: request.maxOutputTokens,
      maxRetries: 0,
      abortSignal: request.signal,
      onError: ({ error }) => {
        streamError = error;
      },
    });

    async function* items(): AsyncGenerator<StreamItem> {
      let text = '';
      let lastSent = '';
      for await (const part of result.stream) {
        if (part.type === 'start-step') {
          text = '';
          lastSent = '';
        }
        if (part.type === 'tool-call' && part.invalid !== true) {
          yield { type: 'tool-call', name: part.toolName, input: part.input };
        }
        if (part.type === 'error') throw toError(part.error);
        if (part.type !== 'text-delta') continue;
        text += part.text;
        const { value } = await parsePartialJson(withoutFence(text));
        const sent = JSON.stringify(value);
        if (isPlainObject(value) && sent !== lastSent) {
          lastSent = sent;
          yield { type: 'partial', value };
        }
      }
      if (streamError !== undefined) throw toError(streamError);
    }

    const final = (async () => {
      const [text, usage, finishReason] = await Promise.all([result.text, result.usage, result.finishReason]);
      if (finishReason === 'tool-calls') {
        throw new Error(
          `The model did not answer within ${String(request.maxSteps ?? DEFAULT_MAX_STEPS)} steps.`,
        );
      }
      const cleaned = withoutFence(text);
      const parsed = parseJson(cleaned);
      return { object: parsed.ok ? parsed.value : cleaned, usage: toUsage(usage) };
    })();
    final.catch(() => undefined);

    return { items: items(), result: final };
  }
}

function contentOf(request: StructuredRequest) {
  return [
    ...(request.image === undefined
      ? []
      : [{ type: 'image' as const, image: request.image.data, mediaType: request.image.mimeType }]),
    { type: 'text' as const, text: request.prompt },
  ];
}
