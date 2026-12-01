import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { NoObjectGeneratedError, Output, streamText, type LanguageModelUsage } from 'ai';
import type { AiProvider, StructuredRequest, StructuredStream, Usage } from './provider.ts';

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

/** Gemini through the Vercel AI SDK. Used in local development (decision `ai-provider-per-environment`). */
export class GoogleProvider implements AiProvider {
  readonly name = 'google';
  private readonly google;

  constructor(apiKey: string) {
    this.google = createGoogleGenerativeAI({ apiKey });
  }

  streamStructured(request: StructuredRequest): StructuredStream {
    let streamError: unknown;
    const content = [
      ...(request.image === undefined
        ? []
        : [{ type: 'image' as const, image: request.image.data, mediaType: request.image.mimeType }]),
      { type: 'text' as const, text: request.prompt },
    ];
    const result = streamText({
      model: this.google(request.model),
      instructions: request.system,
      messages: [{ role: 'user', content }],
      output: Output.object({ schema: request.schema }),
      maxOutputTokens: request.maxOutputTokens,
      maxRetries: 0,
      abortSignal: request.signal,
      onError: ({ error }) => {
        streamError = error;
      },
    });

    async function* partials(): AsyncGenerator {
      for await (const partial of result.partialOutputStream) yield partial;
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

    return { partials: partials(), result: final };
  }
}
