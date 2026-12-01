import { streamEventSchema, type StreamEvent } from './events.ts';

/** Writes one event in Server-Sent Events format. */
export function toSse(event: StreamEvent): string {
  return `id: ${String(event.id)}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/** The result of reading one SSE message: a valid event, or the reason it is not one. */
export type ParsedMessage =
  { readonly ok: true; readonly event: StreamEvent } | { readonly ok: false; readonly error: string };

/**
 * Reads SSE text that arrives in chunks of any size and returns each complete event.
 * Keep one parser per stream. Messages with no `data` line (comments such as `: ping`, `retry:` lines) are skipped.
 * Line endings may be `\n`, `\r\n` or `\r`, also when a `\r\n` is split across two chunks.
 */
export class SseParser {
  private buffer = '';
  private pendingCarriageReturn = false;

  push(chunk: string): ParsedMessage[] {
    let text = (this.pendingCarriageReturn ? '\r' : '') + chunk;
    this.pendingCarriageReturn = text.endsWith('\r');
    if (this.pendingCarriageReturn) text = text.slice(0, -1);
    this.buffer += text.replace(/\r\n?/g, '\n');
    const messages = this.buffer.split('\n\n');
    this.buffer = messages.pop() ?? '';
    return messages.flatMap(parseMessage);
  }

  /** Returns the last message when the stream ends without a blank line after it. */
  flush(): ParsedMessage[] {
    const rest = this.buffer + (this.pendingCarriageReturn ? '\n' : '');
    this.buffer = '';
    this.pendingCarriageReturn = false;
    return parseMessage(rest);
  }
}

function parseMessage(message: string): ParsedMessage[] {
  const data = message
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).replace(/^ /, ''))
    .join('\n');
  if (data === '') return [];
  let json: unknown;
  try {
    json = JSON.parse(data);
  } catch {
    return [{ ok: false, error: 'An SSE message has data that is not JSON.' }];
  }
  const result = streamEventSchema.safeParse(json);
  return [result.success ? { ok: true, event: result.data } : { ok: false, error: result.error.message }];
}
