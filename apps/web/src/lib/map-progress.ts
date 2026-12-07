import type { StreamEvent } from '@transpose/events';

/** What the person sees while Map builds a screen. `tree` is a component tree: partial while the model writes, whole at the end. */
export interface MapProgress {
  readonly tree: unknown;
  readonly final: boolean;
  readonly fallback: boolean;
  readonly note: string | undefined;
  readonly error: string | undefined;
  readonly finished: boolean;
}

/** The state before the first event. */
export const emptyMapProgress: MapProgress = {
  tree: undefined,
  final: false,
  fallback: false,
  note: undefined,
  error: undefined,
  finished: false,
};

export function lookupNote(name: string, input: string): string {
  return name === 'searchComponents' ? `Searching for “${input}”…` : `Looking up ${input}…`;
}

/** Adds one event to the progress. `map.done` replaces the partial trees with the final one. */
export function applyMapEvent(progress: MapProgress, event: StreamEvent): MapProgress {
  switch (event.type) {
    case 'tool.called':
      return { ...progress, note: lookupNote(event.name, event.input) };
    case 'map.partial':
      return { ...progress, tree: event.tree, note: 'Building the screen…' };
    case 'map.done':
      return { ...progress, tree: event.tree, final: true, fallback: event.fallback, note: undefined };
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
    case 'usage':
    case 'patch.proposed':
    case 'links.proposed':
      return progress;
  }
}
