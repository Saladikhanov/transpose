import type { SemanticTree } from '@transpose/events';
import { z } from 'zod';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** A failed call to the API, with a message for the person. */
export class ApiError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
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

const screenIdsSchema = z.strictObject({ projectId: z.uuid(), screenId: z.uuid() });
const uploadSchema = z.strictObject({
  projectId: z.uuid(),
  screens: z.array(z.strictObject({ screenId: z.uuid(), position: z.number().int() })).min(1),
});

/** Where the server keeps one screen. */
export type ScreenIds = z.infer<typeof screenIdsSchema>;

/** Uploads one screenshot and returns the ids of the new project and screen. */
export async function uploadScreenshot(file: File, signal: AbortSignal): Promise<ScreenIds> {
  const form = new FormData();
  form.append('screenshot', file);
  const response = await fetch('/api/projects', { method: 'POST', body: form, signal });
  if (!response.ok) throw new ApiError(await messageOf(response), response.status);
  const parsed = uploadSchema.safeParse(await response.json());
  const ids = parsed.success
    ? screenIdsSchema.safeParse({
        projectId: parsed.data.projectId,
        screenId: parsed.data.screens[0]?.screenId,
      })
    : undefined;
  if (ids?.success !== true) {
    throw new ApiError('The server answered in a way this page does not know. Try again.');
  }
  return ids.data;
}

/** Starts the analysis of one screen. The response is an event stream. */
export async function startAnalyze(ids: ScreenIds, signal: AbortSignal): Promise<Response> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/analyze`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
    signal,
  });
  if (!response.ok) throw new ApiError(await messageOf(response), response.status);
  return response;
}

/** Starts Map for one screen, from the approved plan. The response is an event stream. */
export async function startMap(ids: ScreenIds, signal: AbortSignal): Promise<Response> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/map`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream' },
    signal,
  });
  if (!response.ok) throw new ApiError(await messageOf(response), response.status);
  return response;
}

/** Asks for a patch for one selected element. `path` is a JSON Pointer. The response is an event stream. */
export async function startEdit(
  ids: ScreenIds,
  path: string,
  instruction: string,
  signal: AbortSignal,
): Promise<Response> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/edit`, {
    method: 'POST',
    headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, instruction }),
    signal,
  });
  if (!response.ok) throw new ApiError(await messageOf(response), response.status);
  return response;
}

/** Saves the component tree that the person applied or undid. The server refuses a tree that has problems. */
export async function saveComponentTree(ids: ScreenIds, tree: unknown): Promise<void> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/component-tree`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tree }),
  });
  if (!response.ok) throw new ApiError(await messageOf(response), response.status);
}

/** Saves the plan that the person approved. */
export async function approvePlan(ids: ScreenIds, tree: SemanticTree): Promise<void> {
  const response = await fetch(`/api/projects/${ids.projectId}/screens/${ids.screenId}/plan`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tree }),
  });
  if (!response.ok) throw new ApiError(await messageOf(response), response.status);
}
