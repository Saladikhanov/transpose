import type { SemanticTree, StreamEvent } from '@transpose/events';

/** One region as it grows during the stream. */
export interface PreviewRegion {
  readonly id: string;
  readonly role: SemanticTree['regions'][number]['role'];
  readonly label: string;
  readonly elements: SemanticTree['regions'][number]['elements'];
}

/** What the person sees while a screen is read. `tree` is set when the model is done. */
export interface Progress {
  readonly regions: readonly PreviewRegion[];
  readonly tree: SemanticTree | undefined;
  readonly note: string | undefined;
  readonly error: string | undefined;
  readonly finished: boolean;
}

/** The state before the first event. */
export const emptyProgress: Progress = {
  regions: [],
  tree: undefined,
  note: undefined,
  error: undefined,
  finished: false,
};

/** Adds one event to the progress. `screen.done` replaces the streamed preview with the final tree. */
export function applyEvent(progress: Progress, event: StreamEvent): Progress {
  switch (event.type) {
    case 'region.found':
      return {
        ...progress,
        note: undefined,
        regions: [...progress.regions, { ...event.region, elements: [] }],
      };
    case 'element.found':
      return {
        ...progress,
        note: undefined,
        regions: progress.regions.map((region) =>
          region.id === event.regionId
            ? { ...region, elements: [...region.elements, event.element] }
            : region,
        ),
      };
    case 'retry':
      return { ...progress, note: 'The model is busy. Trying again.' };
    case 'repair.attempt':
      return { ...progress, note: 'Checking the answer again.' };
    case 'screen.done':
      return { ...progress, regions: event.tree.regions, tree: event.tree, note: undefined };
    case 'error':
      return { ...progress, error: event.message, note: undefined, finished: true };
    case 'done':
      return { ...progress, finished: true };
    case 'step.started':
    case 'screen.started':
    case 'usage':
    case 'tool.called':
    case 'map.partial':
    case 'map.done':
    case 'patch.proposed':
    case 'links.proposed':
      return progress;
  }
}
