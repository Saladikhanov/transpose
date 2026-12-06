import type { StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import { foldEvents } from './step-outcome.ts';

const SCREEN = '3f1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a11';
const usage = (input: number | null, cost: number | null, ms: number): StreamEvent => ({
  id: 0,
  type: 'usage',
  inputTokens: input,
  outputTokens: 5,
  costUsd: cost,
  latencyMs: ms,
});

describe('foldEvents', () => {
  it('reads the tree and the usage of an Analyze step', () => {
    const tree = { screen: { title: 'T', summary: 'S' }, regions: [] };
    const outcome = foldEvents(
      [
        { id: 0, type: 'step.started', step: 'analyze' },
        { id: 1, type: 'repair.attempt', attempt: 1 },
        usage(100, 0.01, 1000),
        usage(50, 0.02, 500),
        { id: 2, type: 'screen.done', screenId: SCREEN, tree } as unknown as StreamEvent,
        { id: 3, type: 'done' },
      ],
      'analyze',
    );
    expect(outcome).toMatchObject({
      tree,
      fallback: false,
      repairs: 1,
      inputTokens: 150,
      outputTokens: 10,
      modelMs: 1500,
      error: undefined,
    });
    expect(outcome.costUsd).toBeCloseTo(0.03);
  });

  it('reads the tree and the fallback of a Map step', () => {
    const outcome = foldEvents(
      [
        { id: 0, type: 'map.done', screenId: SCREEN, tree: { component: 'Stack' }, fallback: true },
        { id: 1, type: 'done' },
      ],
      'map',
    );
    expect(outcome).toMatchObject({ tree: { component: 'Stack' }, fallback: true, error: undefined });
  });

  it('uses null for tokens and cost when no call reports them', () => {
    const outcome = foldEvents([usage(null, null, 10)], 'map');
    expect(outcome).toMatchObject({ inputTokens: null, costUsd: null, modelMs: 10 });
  });

  it('gives the message of an error event', () => {
    const outcome = foldEvents(
      [{ id: 0, type: 'error', message: 'The model is busy.', retryable: true }],
      'analyze',
    );
    expect(outcome).toMatchObject({ tree: undefined, error: 'The model is busy.' });
  });

  it('says so when the stream ends with no result and no error', () => {
    expect(foldEvents([{ id: 0, type: 'done' }], 'map').error).toBe('The stream ended with no result.');
  });

  it('does not read a Map result as an Analyze result', () => {
    const events: StreamEvent[] = [{ id: 0, type: 'map.done', screenId: SCREEN, tree: {}, fallback: false }];
    expect(foldEvents(events, 'analyze').tree).toBeUndefined();
  });
});
