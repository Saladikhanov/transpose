import { toSse, type StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { readEvents, StreamError } from './read-events.ts';

const screenId = '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e';
const started: StreamEvent = { id: 0, type: 'screen.started', screenId };
const done: StreamEvent = { id: 1, type: 'done' };
const failed: StreamEvent = { id: 1, type: 'error', message: 'Busy.', retryable: true };

function responseOf(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body);
}

async function collect(response: Response): Promise<StreamEvent[]> {
  const events: StreamEvent[] = [];
  for await (const event of readEvents(response)) events.push(event);
  return events;
}

describe('readEvents', () => {
  it('reads events that arrive in pieces, and skips pings', async () => {
    const text = `: ping\n\n${toSse(started)}${toSse(done)}`;
    const middle = Math.floor(text.length / 2);
    const events = await collect(responseOf([text.slice(0, middle), text.slice(middle)]));
    expect(events).toEqual([started, done]);
  });

  it('ends after an error event', async () => {
    expect(await collect(responseOf([toSse(started), toSse(failed)]))).toEqual([started, failed]);
  });

  it('throws when the stream ends without done or error', async () => {
    await expect(collect(responseOf([toSse(started)]))).rejects.toThrow(StreamError);
  });

  it('throws when a message is not a valid event', async () => {
    await expect(collect(responseOf(['data: {"type":"nope"}\n\n']))).rejects.toThrow(StreamError);
  });

  it('cancels the body when the reader stops early', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode(toSse(started)));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const event of readEvents(new Response(body))) {
      expect(event).toEqual(started);
      break;
    }
    expect(cancelled).toBe(true);
  });
});
