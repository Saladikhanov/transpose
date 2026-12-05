import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { FakeProvider, type FakeReply } from './fake-provider.ts';
import { defineTool } from './provider.ts';
import { AiCallError, runStructured, type RunEvent, type RunOptions } from './run-structured.ts';
import type { StreamItem } from './provider.ts';
import { MemoryTraceSink } from './trace.ts';

const answer: FakeReply = { kind: 'object', partials: [{ a: 1 }, { a: 1, b: 2 }], object: { a: 1, b: 2 } };

function setup(replies: readonly FakeReply[], overrides: Partial<RunOptions> = {}) {
  const sink = new MemoryTraceSink();
  const provider = new FakeProvider(
    (_request, call) => replies[Math.min(call, replies.length - 1)] ?? answer,
  );
  const options: RunOptions = {
    provider,
    request: { model: 'fake-analyze', system: 's', prompt: 'p', schema: z.unknown(), maxOutputTokens: 100 },
    trace: { step: 'analyze', screenId: null, promptName: 'analyze', promptVersion: '1' },
    sink,
    signal: new AbortController().signal,
    timeoutMs: 1000,
    retryDelaysMs: [5, 10],
    ...overrides,
  };
  return { sink, options };
}

async function collect(options: RunOptions): Promise<{ events: RunEvent[]; error: unknown }> {
  const events: RunEvent[] = [];
  try {
    for await (const event of runStructured(options)) events.push(event);
    return { events, error: undefined };
  } catch (error) {
    return { events, error };
  }
}

describe('runStructured', () => {
  it('streams partials, then the result, and records one ok row', async () => {
    const { sink, options } = setup([answer]);
    const { events, error } = await collect(options);
    expect(error).toBeUndefined();
    expect(events.map((event) => event.type)).toEqual(['partial', 'partial', 'result']);
    expect(sink.rows).toHaveLength(1);
    expect(sink.rows[0]).toMatchObject({
      status: 'ok',
      provider: 'fake',
      model: 'fake-analyze',
      promptName: 'analyze',
      promptVersion: '1',
      inputTokens: 100,
      outputTokens: 50,
      retries: 0,
      repairs: 0,
      fallback: false,
      errorMessage: null,
    });
    expect(sink.rows[0]?.firstTokenMs).not.toBeNull();
  });

  it('retries on 503, then succeeds, and counts the retries', async () => {
    const { sink, options } = setup([
      { kind: 'http-error', statusCode: 503 },
      { kind: 'http-error', statusCode: 503 },
      answer,
    ]);
    const { events, error } = await collect(options);
    expect(error).toBeUndefined();
    const retries = events.flatMap((event) => (event.type === 'retry' ? [event.delayMs] : []));
    expect(retries).toEqual([5, 10]);
    expect(sink.rows[0]).toMatchObject({ status: 'ok', retries: 2 });
  });

  it('stops after 2 retries with a retryable error and no silent fallback', async () => {
    const { sink, options } = setup([{ kind: 'http-error', statusCode: 503 }]);
    const { error } = await collect(options);
    expect(error).toBeInstanceOf(AiCallError);
    expect(error).toMatchObject({ status: 'error', retryable: true });
    expect(sink.rows).toHaveLength(1);
    expect(sink.rows[0]).toMatchObject({ status: 'error', retries: 2, model: 'fake-analyze' });
  });

  it('does not retry a 400', async () => {
    const { sink, options } = setup([{ kind: 'http-error', statusCode: 400 }, answer]);
    const { error } = await collect(options);
    expect(error).toMatchObject({ status: 'error', retryable: false });
    expect(sink.rows[0]?.retries).toBe(0);
  });

  it('ends with status timeout when the model does not answer in time', async () => {
    const { sink, options } = setup([{ kind: 'hang' }], { timeoutMs: 30 });
    const { error } = await collect(options);
    expect(error).toMatchObject({ status: 'timeout' });
    expect(sink.rows).toHaveLength(1);
    expect(sink.rows[0]).toMatchObject({
      status: 'timeout',
      firstTokenMs: null,
      inputTokens: null,
      retries: 0,
    });
    expect(sink.rows[0]?.errorMessage).toContain('30 ms');
  });

  it('ends with status cancelled when the client aborts', async () => {
    const client = new AbortController();
    const { sink, options } = setup([{ kind: 'hang' }], { signal: client.signal });
    setTimeout(() => {
      client.abort();
    }, 20);
    const { error } = await collect(options);
    expect(error).toMatchObject({ status: 'cancelled' });
    expect(sink.rows).toHaveLength(1);
    expect(sink.rows[0]).toMatchObject({ status: 'cancelled', errorMessage: null, firstTokenMs: null });
  });

  it('records cancelled when the reader stops early, and stops the model call', async () => {
    let modelSignal: AbortSignal | undefined;
    const sink = new MemoryTraceSink();
    const provider = new FakeProvider((request) => {
      modelSignal = request.signal;
      return answer;
    });
    const { options } = setup([answer]);
    for await (const event of runStructured({ ...options, provider, sink })) {
      if (event.type === 'partial') break;
    }
    expect(sink.rows).toHaveLength(1);
    expect(sink.rows[0]).toMatchObject({ status: 'cancelled', errorMessage: null });
    expect(sink.rows[0]?.firstTokenMs).not.toBeNull();
    expect(modelSignal?.aborted).toBe(true);
  });

  it('does not retry after the first partial', async () => {
    const sink = new MemoryTraceSink();
    let calls = 0;
    const provider = new FakeProvider(() => {
      calls += 1;
      return answer;
    });
    const failing = {
      name: 'fake' as const,
      streamStructured: (request: Parameters<typeof provider.streamStructured>[0]) => {
        const stream = provider.streamStructured(request);
        async function* items(): AsyncGenerator<StreamItem> {
          for await (const item of stream.items) {
            yield item;
            throw Object.assign(new Error('busy'), { statusCode: 503 });
          }
        }
        return { items: items(), result: stream.result };
      },
    };
    const { options } = setup([answer]);
    const { error } = await collect({ ...options, provider: failing, sink });
    expect(error).toMatchObject({ status: 'error' });
    expect(calls).toBe(1);
    expect(sink.rows[0]?.retries).toBe(0);
  });

  it('passes the tool calls on, runs the tools, and counts them in the trace row', async () => {
    const executed: unknown[] = [];
    const lookup = defineTool({
      description: 'Looks up one component.',
      inputSchema: z.object({ name: z.string() }),
      execute: (input) => {
        executed.push(input);
        return { found: true };
      },
    });
    const reply: FakeReply = {
      kind: 'object',
      partials: [{ a: 1 }],
      object: { a: 1 },
      toolCalls: [
        { name: 'lookup', input: { name: 'Panel' } },
        { name: 'lookup', input: { name: 'Button' } },
      ],
    };
    const { sink, options } = setup([reply]);
    const { events, error } = await collect({
      ...options,
      request: { model: 'fake-analyze', system: 's', prompt: 'p', maxOutputTokens: 100, tools: { lookup } },
    });
    expect(error).toBeUndefined();
    expect(events.map((event) => event.type)).toEqual(['tool-call', 'tool-call', 'partial', 'result']);
    expect(events[0]).toEqual({ type: 'tool-call', name: 'lookup', input: { name: 'Panel' } });
    expect(executed).toEqual([{ name: 'Panel' }, { name: 'Button' }]);
    expect(sink.rows[0]).toMatchObject({ status: 'ok', toolCalls: 2, step: 'analyze' });
  });

  it('does not run or count a call to an unknown tool or with bad input, and keeps going when a tool throws', async () => {
    const executed: unknown[] = [];
    const lookup = defineTool({
      description: 'Looks up one component.',
      inputSchema: z.object({ name: z.string() }),
      execute: (input) => {
        executed.push(input.name);
        if (input.name === 'Boom') throw new Error('db down');
        return {};
      },
    });
    const reply: FakeReply = {
      kind: 'object',
      partials: [],
      object: { a: 1 },
      toolCalls: [
        { name: 'nope', input: {} },
        { name: 'lookup', input: { name: 42 } },
        { name: 'lookup', input: { name: 'Boom' } },
        { name: 'lookup', input: { name: 'Panel' } },
      ],
    };
    const { sink, options } = setup([reply]);
    const { events, error } = await collect({
      ...options,
      request: { model: 'fake-analyze', system: 's', prompt: 'p', maxOutputTokens: 100, tools: { lookup } },
    });
    expect(error).toBeUndefined();
    expect(events.filter((event) => event.type === 'tool-call')).toHaveLength(2);
    expect(executed).toEqual(['Boom', 'Panel']);
    expect(sink.rows[0]).toMatchObject({ status: 'ok', toolCalls: 2 });
  });

  it('refuses a request with both a schema and tools', async () => {
    const { options } = setup([answer]);
    const lookup = defineTool({ description: 'x', inputSchema: z.object({}), execute: () => ({}) });
    const { error } = await collect({ ...options, request: { ...options.request, tools: { lookup } } });
    expect(error).toMatchObject({ status: 'error' });
  });

  it('does not retry a busy model after a tool call was shown', async () => {
    let calls = 0;
    const provider = {
      name: 'fake' as const,
      streamStructured: () => {
        calls += 1;
        async function* items(): AsyncGenerator<StreamItem> {
          await Promise.resolve();
          yield { type: 'tool-call', name: 'lookup', input: {} };
          throw Object.assign(new Error('busy'), { statusCode: 503 });
        }
        return { items: items(), result: new Promise<never>(() => undefined) };
      },
    };
    const { options } = setup([answer]);
    const { error } = await collect({ ...options, provider });
    expect(error).toMatchObject({ status: 'error' });
    expect(calls).toBe(1);
  });

  it('sends the step of the trace to the provider', async () => {
    let seen = '';
    const provider = new FakeProvider((request) => {
      seen = request.step;
      return answer;
    });
    const { options } = setup([answer], {
      provider,
      trace: { step: 'map', screenId: null, promptName: 'map', promptVersion: '1' },
    });
    await collect(options);
    expect(seen).toBe('map');
  });

  it('writes the ok row before the result event, so the caller can mark a fallback at once', async () => {
    const { sink, options } = setup([answer]);
    for await (const event of runStructured(options)) {
      if (event.type === 'result') {
        expect(sink.rows.map((row) => row.id)).toEqual([event.callId]);
        await sink.markFallback(event.callId);
      }
    }
    expect(sink.rows).toHaveLength(1);
    expect(sink.rows[0]).toMatchObject({ status: 'ok', fallback: true });
  });

  it('stops the model call after a non-retryable error', async () => {
    let modelSignal: AbortSignal | undefined;
    const provider = new FakeProvider((request) => {
      modelSignal = request.signal;
      return { kind: 'http-error', statusCode: 400 };
    });
    const { sink, options } = setup([answer]);
    await collect({ ...options, provider, sink });
    expect(modelSignal?.aborted).toBe(true);
  });
});
