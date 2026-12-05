import { wait } from './wait.ts';
import {
  ProviderHttpError,
  type AiProvider,
  type StreamItem,
  type StructuredRequest,
  type StructuredStream,
  type Usage,
} from './provider.ts';

/** What the fake model does for one attempt. */
export type FakeReply =
  | {
      readonly kind: 'object';
      readonly partials: readonly unknown[];
      readonly object: unknown;
      readonly usage?: Usage;
      readonly toolCalls?: readonly { readonly name: string; readonly input: unknown }[];
    }
  | { readonly kind: 'http-error'; readonly statusCode: number }
  | { readonly kind: 'hang' };

/** Chooses the reply for each call. `call` counts from 0 across the provider's life. */
export type FakeScript = (request: StructuredRequest, call: number) => FakeReply;

/** A model with no network. Tests and CI use it; it needs no key (decision `ai-provider-per-environment`). */
export class FakeProvider implements AiProvider {
  readonly name = 'fake';
  private calls = 0;
  private readonly script: FakeScript;
  private readonly delayMs: number;

  constructor(script: FakeScript, delayMs = 0) {
    this.script = script;
    this.delayMs = delayMs;
  }

  streamStructured(request: StructuredRequest): StructuredStream {
    if (request.schema !== undefined && request.tools !== undefined) {
      throw new Error('A request cannot have both a schema and tools. Use tools with JSON text.');
    }
    const reply = this.script(request, this.calls);
    this.calls += 1;
    const { delayMs } = this;
    let finish: (value: { object: unknown; usage: Usage }) => void = () => undefined;
    let fail: (error: unknown) => void = () => undefined;
    const result = new Promise<{ object: unknown; usage: Usage }>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
    result.catch(() => undefined);

    async function* items(): AsyncGenerator<StreamItem> {
      try {
        if (reply.kind === 'http-error')
          throw new ProviderHttpError(reply.statusCode, `Fake HTTP ${String(reply.statusCode)}`);
        if (reply.kind === 'hang') {
          await wait(60 * 60 * 1000, request.signal);
          return;
        }
        for (const call of reply.toolCalls ?? []) {
          const tool = request.tools?.[call.name];
          if (tool === undefined || !tool.inputSchema.safeParse(call.input).success) continue;
          await wait(delayMs, request.signal);
          yield { type: 'tool-call', name: call.name, input: call.input };
          try {
            await Promise.resolve(tool.execute(call.input, request.signal));
          } catch {
            continue;
          }
        }
        for (const partial of reply.partials) {
          await wait(delayMs, request.signal);
          yield { type: 'partial', value: partial };
        }
        finish({ object: reply.object, usage: reply.usage ?? { inputTokens: 100, outputTokens: 50 } });
      } catch (error) {
        fail(error);
        throw error;
      }
    }

    return { items: items(), result };
  }
}
