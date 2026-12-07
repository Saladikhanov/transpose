import { FakeProvider, type AiSetup, type FakeReply } from '@transpose/ai';
import { createDatabase } from '@transpose/db';
import { SseParser, type StreamEvent } from '@transpose/events';
import type { Response } from 'supertest';

/** A file that starts like a PNG. The fake provider never reads the pixels. */
export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);

/** An AI setup whose fake model plays `replies` in order, then repeats the last one. */
export function fakeAi(replies: readonly FakeReply[], delayMs = 0): AiSetup {
  return {
    provider: new FakeProvider((_request, call) => {
      const reply = replies[Math.min(call, replies.length - 1)];
      if (reply === undefined) throw new Error('fakeAi needs at least one reply.');
      return reply;
    }, delayMs),
    models: { analyze: 'fake-analyze', map: 'fake-map', edit: 'fake-edit', links: 'fake-links' },
  };
}

/** Reads the whole SSE body of a finished response into events. */
export function eventsOf(response: Response): StreamEvent[] {
  const parser = new SseParser();
  const body: unknown = response.body;
  const parsed = [...parser.push(typeof body === 'string' ? body : response.text), ...parser.flush()];
  return parsed.flatMap((item) => (item.ok ? [item.event] : []));
}

/** A database client for checks in tests. */
export function testDatabase() {
  const url = process.env.DATABASE_URL;
  if (url === undefined)
    throw new Error('DATABASE_URL is not set. Start Postgres with docker compose up -d db.');
  return createDatabase(url);
}
