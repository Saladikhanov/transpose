import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleProvider } from './google-provider.ts';
import { defineTool } from './provider.ts';
import { runStructured, type RunEvent } from './run-structured.ts';
import { MemoryTraceSink } from './trace.ts';

const schema = z.strictObject({ kind: z.enum(['button', 'text']) });

function geminiStream(text: string): Response {
  const chunk = {
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 200, totalTokenCount: 1200 },
  };
  return new Response(`data: ${JSON.stringify(chunk)}\r\n\r\n`, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

const busy = () =>
  new Response(JSON.stringify({ error: { code: 503, message: 'high demand', status: 'UNAVAILABLE' } }), {
    status: 503,
    headers: { 'content-type': 'application/json' },
  });

async function run(sink: MemoryTraceSink) {
  const events: RunEvent[] = [];
  let error: unknown;
  try {
    for await (const event of runStructured({
      provider: new GoogleProvider('test-key'),
      request: { model: 'gemini-test', system: 's', prompt: 'p', schema, maxOutputTokens: 100 },
      trace: { step: 'analyze', screenId: null, promptName: 'analyze', promptVersion: '1' },
      sink,
      signal: new AbortController().signal,
      timeoutMs: 5000,
      retryDelaysMs: [5, 10],
    })) {
      events.push(event);
    }
  } catch (caught) {
    error = caught;
  }
  return { events, error };
}

describe('GoogleProvider (with a stubbed fetch, no network)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('returns a valid object with token counts', async () => {
    fetchMock.mockResolvedValue(geminiStream('{"kind":"button"}'));
    const sink = new MemoryTraceSink();
    const { events, error } = await run(sink);
    expect(error).toBeUndefined();
    expect(events.at(-1)).toMatchObject({ type: 'result', object: { kind: 'button' } });
    expect(sink.rows[0]).toMatchObject({
      status: 'ok',
      inputTokens: 1000,
      outputTokens: 200,
      provider: 'google',
    });
  });

  it('returns JSON that fails the schema, with its tokens, so the caller can repair it', async () => {
    fetchMock.mockResolvedValue(geminiStream('{"kind":"carousel"}'));
    const sink = new MemoryTraceSink();
    const { events, error } = await run(sink);
    expect(error).toBeUndefined();
    expect(events.at(-1)).toMatchObject({ type: 'result', object: { kind: 'carousel' } });
    expect(sink.rows[0]).toMatchObject({ status: 'ok', inputTokens: 1000, outputTokens: 200 });
  });

  it('returns text that is not JSON as a string, so the caller can repair it', async () => {
    fetchMock.mockResolvedValue(geminiStream('{"kind":"butt'));
    const sink = new MemoryTraceSink();
    const { events, error } = await run(sink);
    expect(error).toBeUndefined();
    expect(events.at(-1)).toMatchObject({ type: 'result', object: '{"kind":"butt' });
    expect(sink.rows[0]?.status).toBe('ok');
  });

  describe('with tools and JSON text', () => {
    const executed: unknown[] = [];
    let toolSignal: AbortSignal | undefined;
    const lookup = defineTool({
      description: 'Looks up one component.',
      inputSchema: z.object({ name: z.string() }),
      execute: (input, signal) => {
        executed.push(input);
        toolSignal = signal;
        if (input.name === 'Boom') throw new Error('db down');
        return { found: true };
      },
    });

    function callStream(name: string, args: unknown): Response {
      const chunk = {
        candidates: [
          { content: { role: 'model', parts: [{ functionCall: { name, args } }] }, finishReason: 'STOP' },
        ],
        usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20, totalTokenCount: 1020 },
      };
      return new Response(`data: ${JSON.stringify(chunk)}\r\n\r\n`, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    }

    async function runWithTools(sink: MemoryTraceSink, maxSteps?: number) {
      const events: RunEvent[] = [];
      for await (const event of runStructured({
        provider: new GoogleProvider('test-key'),
        request: {
          model: 'gemini-test',
          system: 's',
          prompt: 'p',
          tools: { lookup },
          ...(maxSteps === undefined ? {} : { maxSteps }),
          maxOutputTokens: 100,
        },
        trace: { step: 'map', screenId: null, promptName: 'map', promptVersion: '1' },
        sink,
        signal: new AbortController().signal,
        timeoutMs: 5000,
        retryDelaysMs: [5, 10],
      })) {
        events.push(event);
      }
      return events;
    }

    beforeEach(() => {
      executed.length = 0;
    });

    it('runs a tool call, sends its result back, and returns the parsed JSON answer', async () => {
      fetchMock
        .mockResolvedValueOnce(callStream('lookup', { name: 'Panel' }))
        .mockResolvedValueOnce(geminiStream('{"component":"Panel","children":["Hi"]}'));
      const sink = new MemoryTraceSink();
      const events = await runWithTools(sink);
      expect(events.map((event) => event.type)).toEqual(['tool-call', 'partial', 'result']);
      expect(events[0]).toEqual({ type: 'tool-call', name: 'lookup', input: { name: 'Panel' } });
      expect(executed).toEqual([{ name: 'Panel' }]);
      expect(events.at(-1)).toMatchObject({ object: { component: 'Panel', children: ['Hi'] } });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(sink.rows[0]).toMatchObject({
        status: 'ok',
        toolCalls: 1,
        inputTokens: 2000,
        outputTokens: 220,
      });
    });

    function textAndCall(text: string, name: string, args: unknown): Response {
      const chunk = {
        candidates: [
          {
            content: { role: 'model', parts: [{ text }, { functionCall: { name, args } }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
      };
      return new Response(`data: ${JSON.stringify(chunk)}\r\n\r\n`, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    }

    it('still streams partial values after text that came before a tool call', async () => {
      fetchMock
        .mockResolvedValueOnce(textAndCall('I will look up Panel first.', 'lookup', { name: 'Panel' }))
        .mockResolvedValueOnce(geminiStream('{"component":"Panel"}'));
      const events = await runWithTools(new MemoryTraceSink());
      expect(events.map((event) => event.type)).toEqual(['tool-call', 'partial', 'result']);
    });

    it('gives the model the error of a tool that throws, and goes on', async () => {
      fetchMock
        .mockResolvedValueOnce(callStream('lookup', { name: 'Boom' }))
        .mockResolvedValueOnce(geminiStream('{"component":"Panel"}'));
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const sink = new MemoryTraceSink();
      const events = await runWithTools(sink);
      expect(events.at(-1)).toMatchObject({ type: 'result', object: { component: 'Panel' } });
      expect(sink.rows[0]).toMatchObject({ status: 'ok', toolCalls: 1 });
      expect(JSON.stringify(fetchMock.mock.calls[1]?.[1]?.body)).toContain('db down');
    });

    it('does not count a call to an unknown tool', async () => {
      fetchMock
        .mockResolvedValueOnce(callStream('nope', {}))
        .mockResolvedValueOnce(geminiStream('{"component":"Panel"}'));
      const sink = new MemoryTraceSink();
      await runWithTools(sink);
      expect(sink.rows[0]).toMatchObject({ status: 'ok', toolCalls: 0 });
    });

    it('fails with a clear error when the model still calls tools at the step limit', async () => {
      fetchMock.mockImplementation(() => Promise.resolve(callStream('lookup', { name: 'Panel' })));
      const sink = new MemoryTraceSink();
      await expect(runWithTools(sink, 2)).rejects.toMatchObject({ status: 'error' });
      expect(sink.rows[0]?.errorMessage).toContain('within 2 steps');
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('gives a tool the signal of the request', async () => {
      fetchMock
        .mockResolvedValueOnce(callStream('lookup', { name: 'Panel' }))
        .mockResolvedValueOnce(geminiStream('{"component":"Panel"}'));
      await runWithTools(new MemoryTraceSink());
      expect(toolSignal).toBeInstanceOf(AbortSignal);
    });

    it('removes a Markdown fence around the JSON answer', async () => {
      fetchMock.mockResolvedValue(geminiStream('```json\n{"component":"Panel"}\n```'));
      const events = await runWithTools(new MemoryTraceSink());
      expect(events.at(-1)).toMatchObject({ object: { component: 'Panel' } });
    });

    it('returns an answer that is not JSON as a string, so the caller can repair it', async () => {
      fetchMock.mockResolvedValue(geminiStream('Here is the tree: {"component"'));
      const events = await runWithTools(new MemoryTraceSink());
      expect(events.at(-1)).toMatchObject({ object: 'Here is the tree: {"component"' });
    });

    it('refuses a request with both a schema and tools', () => {
      const provider = new GoogleProvider('test-key');
      expect(() =>
        provider.streamStructured({
          step: 'map',
          model: 'm',
          system: 's',
          prompt: 'p',
          schema,
          tools: { lookup },
          maxOutputTokens: 10,
          signal: new AbortController().signal,
        }),
      ).toThrow('both a schema and tools');
    });
  });

  it('retries a 503 twice, then fails with a retryable error', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(busy()));
    const sink = new MemoryTraceSink();
    const { events, error } = await run(sink);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(events.filter((event) => event.type === 'retry')).toHaveLength(2);
    expect(error).toMatchObject({ status: 'error', retryable: true });
    expect(sink.rows[0]).toMatchObject({ status: 'error', retries: 2, model: 'gemini-test' });
  });
});
