import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Output, streamText } from 'ai';
import type { AiProvider, StructuredRequest, StructuredStream } from './provider.ts';

const toError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)));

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
      if (streamError !== undefined) throw toError(streamError);
      const [object, usage] = await Promise.all([result.output, result.usage]);
      return {
        object,
        usage: { inputTokens: usage.inputTokens ?? null, outputTokens: usage.outputTokens ?? null },
      };
    })();
    final.catch(() => undefined);

    return { partials: partials(), result: final };
  }
}
