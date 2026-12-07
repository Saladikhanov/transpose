import { readFileSync } from 'node:fs';
import { SseParser, type SemanticTree, type StreamEvent } from '@transpose/events';
import { z } from 'zod';

const idsSchema = z.strictObject({ projectId: z.uuid(), screenId: z.uuid() });
const uploadSchema = z.object({
  projectId: z.uuid(),
  screens: z.array(z.object({ screenId: z.uuid() })).min(1),
});

/** Where the API keeps one screen. */
export type ScreenIds = z.infer<typeof idsSchema>;

/** A small client for the API that the product uses. The eval runs the same routes as the web page. */
export class EvalApi {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  /** Uploads a PNG file and returns the ids of the new project and screen. */
  async upload(imagePath: string): Promise<ScreenIds> {
    const form = new FormData();
    form.append('screenshot', new File([readFileSync(imagePath)], 'screenshot.png', { type: 'image/png' }));
    const response = await fetch(`${this.baseUrl}/projects`, { method: 'POST', body: form });
    if (!response.ok) throw new Error(`Upload failed with status ${String(response.status)}.`);
    const body = uploadSchema.parse(await response.json());
    const [first] = body.screens;
    return idsSchema.parse({ projectId: body.projectId, screenId: first?.screenId });
  }

  /** Saves the plan that Map starts from. */
  async approvePlan(ids: ScreenIds, tree: SemanticTree): Promise<void> {
    const response = await fetch(`${this.baseUrl}/projects/${ids.projectId}/screens/${ids.screenId}/plan`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tree }),
    });
    if (!response.ok) throw new Error(`Saving the plan failed with status ${String(response.status)}.`);
  }

  /** Runs one step and returns every event, in order. Stops after `timeoutMs`. */
  async runStep(ids: ScreenIds, step: 'analyze' | 'map', timeoutMs: number): Promise<StreamEvent[]> {
    const response = await fetch(
      `${this.baseUrl}/projects/${ids.projectId}/screens/${ids.screenId}/${step}`,
      {
        method: 'POST',
        headers: { Accept: 'text/event-stream' },
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (!response.ok || response.body === null) {
      throw new Error(`The ${step} step failed to start with status ${String(response.status)}.`);
    }
    const parser = new SseParser();
    const decoder = new TextDecoder();
    const events: StreamEvent[] = [];
    const take = (messages: ReturnType<SseParser['push']>): void => {
      for (const message of messages) {
        if (!message.ok) throw new Error(`The API sent an event that is not valid: ${message.error}`);
        events.push(message.event);
      }
    };
    for await (const chunk of response.body) take(parser.push(decoder.decode(chunk, { stream: true })));
    take(parser.push(decoder.decode()));
    take(parser.flush());
    return events;
  }
}
