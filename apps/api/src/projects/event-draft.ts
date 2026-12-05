import type { StreamEvent } from '@transpose/events';

/** An event before the controller gives it its sequence id. */
export type EventDraft = StreamEvent extends infer E
  ? E extends StreamEvent
    ? Omit<E, 'id'>
    : never
  : never;
