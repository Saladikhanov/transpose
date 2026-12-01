import type { StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { applyEvent, emptyProgress } from './progress.ts';

const screenId = '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e';
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
const event = (value: WithoutId<StreamEvent>, id = 0): StreamEvent => ({ ...value, id });

const tree = {
  screen: { title: 'Final', summary: '' },
  regions: [{ id: 'r9', role: 'content' as const, label: 'Other', elements: [] }],
};

describe('applyEvent', () => {
  it('builds regions and elements in the order they arrive', () => {
    const events = [
      event({ type: 'region.found', screenId, region: { id: 'r1', role: 'form', label: 'Form' } }),
      event({
        type: 'element.found',
        screenId,
        regionId: 'r1',
        element: { id: 'e1', kind: 'button', text: 'Go' },
      }),
    ];
    const progress = events.reduce(applyEvent, emptyProgress);
    expect(progress.regions).toEqual([
      { id: 'r1', role: 'form', label: 'Form', elements: [{ id: 'e1', kind: 'button', text: 'Go' }] },
    ]);
    expect(progress.tree).toBeUndefined();
  });

  it('replaces the preview with the final tree on screen.done', () => {
    const start = applyEvent(
      emptyProgress,
      event({ type: 'region.found', screenId, region: { id: 'r1', role: 'form', label: 'Form' } }),
    );
    const done = applyEvent(start, event({ type: 'screen.done', screenId, tree }));
    expect(done.regions).toEqual(tree.regions);
    expect(done.tree).toEqual(tree);
  });

  it('shows a note for a retry and a repair, and clears it at the next item', () => {
    const retry = applyEvent(emptyProgress, event({ type: 'retry', attempt: 1, delayMs: 1000 }));
    expect(retry.note).toBe('The model is busy. Trying again.');
    const repair = applyEvent(retry, event({ type: 'repair.attempt', attempt: 1 }));
    expect(repair.note).toBe('Checking the answer again.');
    const next = applyEvent(
      repair,
      event({ type: 'region.found', screenId, region: { id: 'r1', role: 'form', label: 'Form' } }),
    );
    expect(next.note).toBeUndefined();
  });

  it('ends with the error message, or with done', () => {
    expect(
      applyEvent(emptyProgress, event({ type: 'error', message: 'Busy.', retryable: true })),
    ).toMatchObject({
      error: 'Busy.',
      finished: true,
    });
    expect(applyEvent(emptyProgress, event({ type: 'done' }))).toMatchObject({
      error: undefined,
      finished: true,
    });
  });
});
