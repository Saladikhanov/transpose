import { SseParser, type StreamEvent } from '@transpose/events';

/** The stream broke: a message was not a valid event, or the stream ended without `done` or `error`. */
export class StreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StreamError';
  }
}

/**
 * Reads the events of one SSE response, one by one.
 * Stopping the loop cancels the response body, so the browser closes the connection and the API stops the model call.
 */
export async function* readEvents(response: Response): AsyncGenerator<StreamEvent> {
  if (response.body === null) throw new StreamError('The server sent no stream.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parser = new SseParser();
  let ended = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      const messages = done ? parser.flush() : parser.push(decoder.decode(value, { stream: true }));
      for (const message of messages) {
        if (!message.ok) throw new StreamError(message.error);
        yield message.event;
        if (message.event.type === 'done' || message.event.type === 'error') ended = true;
      }
      if (ended) return;
      if (done) throw new StreamError('The stream ended before the model was done.');
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
