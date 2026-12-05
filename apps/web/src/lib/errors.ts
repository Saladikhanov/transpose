import { ApiError } from './api.ts';
import { StreamError } from './read-events.ts';

/** True when a request was stopped on purpose, for example by Cancel. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** Says what went wrong in words for the person. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiError || error instanceof StreamError) return error.message;
  return 'The server is not reachable. Check your connection and try again.';
}
