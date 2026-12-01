import type { SemanticTree } from '@transpose/events';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** A failed call to the API, with a message for the person. */
export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Checks a chosen file before it goes to the API. Returns a message, or `undefined` when the file is fine. */
export function checkFile(file: File): string | undefined {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Choose a PNG, JPEG or WebP image.';
  if (file.size > MAX_UPLOAD_BYTES) return 'The screenshot is larger than 5 MB.';
  return undefined;
}

async function messageOf(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string') {
      return body.message;
    }
  } catch {
    return `The server answered with status ${String(response.status)}.`;
  }
  return `The server answered with status ${String(response.status)}.`;
}

/** Where the server keeps one screen. */
export interface ScreenIds {
  readonly projectId: string;
  readonly screenId: string;
}

/** Uploads one screenshot and returns the ids of the new project and screen. */
export async function uploadScreenshot(file: File, signal: AbortSignal): Promise<ScreenIds> {
  const form = new FormData();
  form.append('screenshot', file);
  const response = await fetch('/api/projects', { method: 'POST', body: form, signal });
  if (!response.ok) throw new ApiError(await messageOf(response));
  const body = (await response.json()) as ScreenIds;
  return { projectId: body.projectId, screenId: body.screenId };
}

/** Starts the analysis of one screen. The response is an event stream. */
export async function startAnalyze(ids: ScreenIds, signal: AbortSignal): Promise<Response> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/analyze`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
    signal,
  });
  if (!response.ok) throw new ApiError(await messageOf(response));
  return response;
}

/** Saves the plan that the person approved. */
export async function approvePlan(ids: ScreenIds, tree: SemanticTree): Promise<void> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tree }),
  });
  if (!response.ok) throw new ApiError(await messageOf(response));
}
