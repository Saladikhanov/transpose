import type { StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { applyMapEvent, emptyMapProgress } from './map-progress.ts';

const screenId = '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e';
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
const event = (value: WithoutId<StreamEvent>): StreamEvent => ({ ...value, id: 0 });

describe('applyMapEvent', () => {
  it('names what the model looks up', () => {
    const docs = applyMapEvent(
      emptyMapProgress,
      event({ type: 'tool.called', name: 'getComponentDocs', input: 'Panel' }),
    );
    expect(docs.note).toBe('Looking up Panel…');
    const search = applyMapEvent(
      docs,
      event({ type: 'tool.called', name: 'searchComponents', input: 'date picker' }),
    );
    expect(search.note).toBe('Searching for “date picker”…');
  });

  it('takes each partial tree, then replaces it with the final tree and the fallback flag', () => {
    const partial = applyMapEvent(
      emptyMapProgress,
      event({ type: 'map.partial', screenId, tree: { component: 'Stack', children: [] } }),
    );
    expect(partial).toMatchObject({
      tree: { component: 'Stack' },
      final: false,
      note: 'Building the screen…',
    });
    const done = applyMapEvent(
      partial,
      event({ type: 'map.done', screenId, tree: { component: 'Panel' }, fallback: true }),
    );
    expect(done).toMatchObject({
      tree: { component: 'Panel' },
      final: true,
      fallback: true,
      note: undefined,
    });
  });

  it('shows a note for a retry and a repair', () => {
    expect(applyMapEvent(emptyMapProgress, event({ type: 'retry', attempt: 1, delayMs: 1000 })).note).toBe(
      'The model is busy. Trying again.',
    );
    expect(applyMapEvent(emptyMapProgress, event({ type: 'repair.attempt', attempt: 1 })).note).toBe(
      'Checking the answer again.',
    );
  });

  it('ends with an error message, or with done', () => {
    expect(
      applyMapEvent(emptyMapProgress, event({ type: 'error', message: 'Busy.', retryable: true })),
    ).toMatchObject({ error: 'Busy.', finished: true });
    expect(applyMapEvent(emptyMapProgress, event({ type: 'done' }))).toMatchObject({
      error: undefined,
      finished: true,
    });
  });

  it('ignores the Analyze events', () => {
    expect(applyMapEvent(emptyMapProgress, event({ type: 'screen.started', screenId }))).toBe(
      emptyMapProgress,
    );
  });
});
