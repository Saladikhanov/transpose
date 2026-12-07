import type { StreamEvent } from '@transpose/events';
import { parsePatch, type Patch } from '@transpose/manifest';
import { lookupNote } from './map-progress.ts';

/** A patch that the model proposed, with its one-line summary. Nothing has changed yet. */
export interface Proposal {
  readonly summary: string;
  readonly patch: Patch;
}

/** What the person sees while the model prepares a change. */
export interface EditProgress {
  readonly note: string | undefined;
  readonly proposal: Proposal | undefined;
  readonly error: string | undefined;
  readonly finished: boolean;
}

/** The state before the first event. */
export const emptyEditProgress: EditProgress = {
  note: undefined,
  proposal: undefined,
  error: undefined,
  finished: false,
};

/** Adds one event to the progress. The patch in `patch.proposed` is checked again here, because it comes over the network. */
export function applyEditEvent(progress: EditProgress, event: StreamEvent): EditProgress {
  switch (event.type) {
    case 'tool.called':
      return { ...progress, note: lookupNote(event.name, event.input) };
    case 'patch.proposed': {
      const parsed = parsePatch(event.patch);
      if (!parsed.ok) {
        return {
          ...progress,
          error: 'The server sent a change that this page cannot read. Try again.',
          note: undefined,
          finished: true,
        };
      }
      return { ...progress, proposal: { summary: event.summary, patch: parsed.patch }, note: undefined };
    }
    case 'retry':
      return { ...progress, note: 'The model is busy. Trying again.' };
    case 'repair.attempt':
      return { ...progress, note: 'Checking the answer again.' };
    case 'error':
      return { ...progress, error: event.message, note: undefined, finished: true };
    case 'done':
      return { ...progress, finished: true };
    case 'step.started':
    case 'screen.started':
    case 'region.found':
    case 'element.found':
    case 'screen.done':
    case 'map.partial':
    case 'map.done':
    case 'usage':
    case 'links.proposed':
      return progress;
  }
}
