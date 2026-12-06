import type { StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { applyEditEvent, emptyEditProgress } from './edit-progress.ts';

const screenId = '3f1b8f64-5a2b-4a3e-9d0c-1f2a3b4c5d6e';
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
const event = (value: WithoutId<StreamEvent>): StreamEvent => ({ ...value, id: 0 });
const patch = [{ op: 'add', path: '/children/0/props/variant', value: 'secondary' }];

describe('applyEditEvent', () => {
  it('names what the model looks up', () => {
    const docs = applyEditEvent(
      emptyEditProgress,
      event({ type: 'tool.called', name: 'getComponentDocs', input: 'Button' }),
    );
    expect(docs.note).toBe('Looking up Button…');
  });

  it('keeps the proposal with a checked patch, and clears the note', () => {
    const noted = applyEditEvent(emptyEditProgress, event({ type: 'repair.attempt', attempt: 1 }));
    const proposed = applyEditEvent(
      noted,
      event({ type: 'patch.proposed', screenId, summary: 'Make it secondary.', patch }),
    );
    expect(proposed.proposal).toEqual({ summary: 'Make it secondary.', patch });
    expect(proposed.note).toBeUndefined();
    expect(proposed.error).toBeUndefined();
  });

  it('refuses a patch that does not match the patch format, for example a move', () => {
    const bad = applyEditEvent(
      emptyEditProgress,
      event({
        type: 'patch.proposed',
        screenId,
        summary: 'x',
        patch: [{ op: 'move', from: '/a', path: '/b' }],
      }),
    );
    expect(bad.proposal).toBeUndefined();
    expect(bad.error).toContain('cannot read');
    expect(bad.finished).toBe(true);
  });

  it('shows a note for a retry and a repair, and ends with an error or with done', () => {
    expect(applyEditEvent(emptyEditProgress, event({ type: 'retry', attempt: 1, delayMs: 1000 })).note).toBe(
      'The model is busy. Trying again.',
    );
    expect(applyEditEvent(emptyEditProgress, event({ type: 'repair.attempt', attempt: 1 })).note).toBe(
      'Checking the answer again.',
    );
    expect(
      applyEditEvent(emptyEditProgress, event({ type: 'error', message: 'Busy.', retryable: true })),
    ).toMatchObject({ error: 'Busy.', finished: true });
    expect(applyEditEvent(emptyEditProgress, event({ type: 'done' }))).toMatchObject({
      error: undefined,
      finished: true,
    });
  });

  it('ignores the events of the other steps', () => {
    expect(applyEditEvent(emptyEditProgress, event({ type: 'screen.started', screenId }))).toBe(
      emptyEditProgress,
    );
  });
});
