import { streamEventSchema, type StreamEvent } from './events.ts';

/** Writes one event in Server-Sent Events format. */
export function toSse(event: StreamEvent): string {
  return `id: ${String(event.id)}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/** The result of reading one SSE message: a valid event, or the reason it is not one. */
export type ParsedMessage =
  { readonly ok: true; readonly event: StreamEvent } | { readonly ok: false; readonly error: string };

/**
 * Reads SSE text that arrives in chunks of any size and returns each complete message.
 * Keep one parser per stream: a message split across two chunks is kept until it is complete.
 */
export class SseParser {
  private buffer = '';

  push(chunk: string): ParsedMessage[] {
    this.buffer += chunk.replaceAll('\r\n', '\n');
    const messages = this.buffer.split('\n\n');
    this.buffer = messages.pop() ?? '';
    return messages.filter((message) => message.trim() !== '').map(parseMessage);
  }
}

function parseMessage(message: string): ParsedMessage {
  const data = message
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart())
    .join('\n');
  if (data === '') return { ok: false, error: 'An SSE message has no data line.' };
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return { ok: false, error: 'An SSE message has data that is not JSON.' };
  }
  const result = streamEventSchema.safeParse(json);
  return result.success ? { ok: true, event: result.data } : { ok: false, error: result.error.message };
}
