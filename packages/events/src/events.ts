import { z } from 'zod';
import { semanticElementSchema, semanticRegionSchema, semanticTreeSchema } from './semantic-tree.ts';

const base = { id: z.number().int().min(0) };

/**
 * Every event the API streams to the web app. The web app validates each one.
 *
 * Contract for one screen:
 * - `region.found` and `element.found` are a preview from the first model call. Each id comes once.
 * - `screen.done` carries the final tree. It replaces the preview: after a repair, streamed items can differ from it.
 * - Map sends `map.partial` with trees that already pass `validateTree`, and `map.done` with the final tree. `map.done` replaces the preview.
 * - `tree` in Map events is a component tree. This package does not know the manifest, so the reader checks it with `validateTree`.
 * - Edit sends one `patch.proposed` with a short summary and the patch. The patch is a list of operations; this package does not know the format, so the reader checks it with `patchSchema`. Nothing changes until the person applies it.
 * - Links sends one `links.proposed` with the proposed links and the count of links that the server dropped. The pointer is a JSON Pointer into the component tree of `fromScreenId`. Nothing is saved until the person confirms.
 * - A stream ends with `done` or `error`. A stream that ends without either is an error for the reader.
 * - Every `error` can be retried.
 */
export const streamEventSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...base,
    type: z.literal('step.started'),
    step: z.enum(['analyze', 'map', 'edit', 'links']),
  }),
  z.strictObject({ ...base, type: z.literal('screen.started'), screenId: z.uuid() }),
  z.strictObject({
    ...base,
    type: z.literal('region.found'),
    screenId: z.uuid(),
    region: semanticRegionSchema.omit({ elements: true }),
  }),
  z.strictObject({
    ...base,
    type: z.literal('element.found'),
    screenId: z.uuid(),
    regionId: z.string(),
    element: semanticElementSchema,
  }),
  z.strictObject({
    ...base,
    type: z.literal('retry'),
    attempt: z.number().int().min(1),
    delayMs: z.number(),
  }),
  z.strictObject({ ...base, type: z.literal('repair.attempt'), attempt: z.number().int().min(1) }),
  z.strictObject({ ...base, type: z.literal('screen.done'), screenId: z.uuid(), tree: semanticTreeSchema }),
  z.strictObject({
    ...base,
    type: z.literal('usage'),
    inputTokens: z.number().nullable(),
    outputTokens: z.number().nullable(),
    costUsd: z.number().nullable(),
    latencyMs: z.number(),
  }),
  z.strictObject({
    ...base,
    type: z.literal('tool.called'),
    name: z.enum(['searchComponents', 'getComponentDocs']),
    input: z.string().max(200),
  }),
  z.strictObject({ ...base, type: z.literal('map.partial'), screenId: z.uuid(), tree: z.json() }),
  z.strictObject({
    ...base,
    type: z.literal('map.done'),
    screenId: z.uuid(),
    tree: z.json(),
    fallback: z.boolean(),
  }),
  z.strictObject({
    ...base,
    type: z.literal('patch.proposed'),
    screenId: z.uuid(),
    summary: z.string().max(300),
    patch: z.array(z.json()).min(1),
  }),
  z.strictObject({
    ...base,
    type: z.literal('links.proposed'),
    links: z
      .array(
        z.strictObject({
          fromScreenId: z.uuid(),
          pointer: z.string().startsWith('/').max(500),
          toScreenId: z.uuid(),
          reason: z.string().max(200),
        }),
      )
      .max(100),
    dropped: z.number().int().min(0),
  }),
  z.strictObject({ ...base, type: z.literal('error'), message: z.string(), retryable: z.boolean() }),
  z.strictObject({ ...base, type: z.literal('done') }),
]);

/** One event in the stream. */
export type StreamEvent = z.infer<typeof streamEventSchema>;
/** The name of an event type. */
export type StreamEventType = StreamEvent['type'];
