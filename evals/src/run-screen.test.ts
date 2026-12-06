import { AiCallError } from '@transpose/ai';
import type { StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import type { EvalApi, ScreenIds } from './api-client.ts';
import { loadDataset } from './dataset.ts';
import { labelHashOf, MANIFEST } from './inputs.ts';
import { analyzeOk, failedStep, mapOk, screen } from './result-fixtures.ts';
import { needsRun, runScreen, type RunContext } from './run-screen.ts';
import { treeFromLabel } from './tree-from-label.ts';

const entry = loadDataset().find((candidate) => candidate.label.id === 'login');
if (entry === undefined) throw new Error('The login screen is missing.');
const IDS: ScreenIds = {
  projectId: '3f1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a11',
  screenId: '9b1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a22',
};
const fast = { analyzeMs: 1000, mapMs: 1000, busyWaitMs: 1, busyAttempts: 3 };
/** A run context with no browser and no judge. */
const contextOf = (api: EvalApi, extra: Partial<RunContext> = {}): RunContext => ({
  api,
  manifest: MANIFEST,
  timeouts: fast,
  ...extra,
});
const BUSY_TEXT = 'The model is busy. Try again in a minute.';

const busy: StreamEvent[] = [{ id: 0, type: 'error', message: BUSY_TEXT, retryable: true }];
const analyzeDone: StreamEvent[] = [
  {
    id: 0,
    type: 'screen.done',
    screenId: IDS.screenId,
    tree: treeFromLabel(entry.label),
  } as unknown as StreamEvent,
];
const validTree = {
  component: 'Stack',
  props: { gap: '4' },
  children: [{ component: 'Heading', props: { level: 1 }, children: ['Sign in'] }],
};
const mapDone: StreamEvent[] = [
  { id: 0, type: 'map.done', screenId: IDS.screenId, tree: validTree, fallback: false },
];
const sameScreen = { sourceHash: entry.label.sourceHash, labelHash: labelHashOf(entry.label) };

/** A stub of the API. `replies` gives the events of each call of a step, in order. */
function stubApi(replies: { analyze: StreamEvent[][]; map: StreamEvent[][] }): {
  api: EvalApi;
  calls: string[];
} {
  const calls: string[] = [];
  const next = { analyze: 0, map: 0 };
  const api = {
    upload: () => Promise.resolve(IDS),
    approvePlan: () => Promise.resolve(),
    runStep: (_ids: ScreenIds, step: 'analyze' | 'map') => {
      calls.push(step);
      const list = replies[step];
      const events = list[Math.min(next[step], list.length - 1)] ?? [];
      next[step] += 1;
      return Promise.resolve(events);
    },
  } as unknown as EvalApi;
  return { api, calls };
}

describe('runScreen', () => {
  it('scores both steps of a screen that works', async () => {
    const { api } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    const result = await runScreen(entry, contextOf(api));
    expect(result.analyze).toMatchObject({ status: 'ok', recall: 1, precision: 1, attempts: 1 });
    expect(result.map).toMatchObject({ status: 'ok', valid: true, errorCount: 0, attempts: 1 });
    expect(result).toMatchObject(sameScreen);
  });

  it('tries a step again while the model is busy, and counts the tries', async () => {
    const { api, calls } = stubApi({ analyze: [analyzeDone], map: [busy, busy, mapDone] });
    const result = await runScreen(entry, contextOf(api));
    expect(result.map).toMatchObject({ status: 'ok', attempts: 3 });
    expect(calls.filter((call) => call === 'map')).toHaveLength(3);
  });

  it('gives up after the attempts, and records the error and the tries', async () => {
    const { api, calls } = stubApi({ analyze: [analyzeDone], map: [busy] });
    const result = await runScreen(entry, contextOf(api));
    expect(result.map).toMatchObject({ status: 'error', message: BUSY_TEXT, attempts: 3 });
    expect(calls.filter((call) => call === 'map')).toHaveLength(3);
  });

  it('does not try again for an error that is not "busy"', async () => {
    const other: StreamEvent[] = [
      { id: 0, type: 'error', message: 'Something went wrong on our side. Try again.', retryable: true },
    ];
    const { api, calls } = stubApi({ analyze: [other], map: [mapDone] });
    const result = await runScreen(entry, contextOf(api));
    expect(result.analyze.status).toBe('error');
    expect(calls.filter((call) => call === 'analyze')).toHaveLength(1);
  });

  it('records an error when the request itself fails', async () => {
    const api = {
      upload: () => Promise.reject(new Error('connect ECONNREFUSED')),
      approvePlan: () => Promise.resolve(),
      runStep: () => Promise.resolve([]),
    } as unknown as EvalApi;
    const result = await runScreen(entry, contextOf(api));
    expect(result.analyze).toMatchObject({ status: 'error', message: 'connect ECONNREFUSED' });
  });

  describe('with an earlier result', () => {
    it('repeats only the step that got "busy", and adds the tries', async () => {
      const earlier = screen('login', {
        ...sameScreen,
        analyze: analyzeOk(0.9, 0.9),
        map: { ...failedStep(BUSY_TEXT), attempts: 4 },
      });
      const { api, calls } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
      const result = await runScreen(entry, contextOf(api), earlier);
      expect(calls).toEqual(['map']);
      expect(result.analyze).toMatchObject({ recall: 0.9 });
      expect(result.map).toMatchObject({ status: 'ok', valid: true, attempts: 5 });
    });

    it('keeps an error that is not "busy", so a real failure stays in the results', async () => {
      const earlier = screen('login', {
        ...sameScreen,
        analyze: failedStep('The screenshot could not be read.'),
        map: mapOk(true),
      });
      const { api, calls } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
      const result = await runScreen(entry, contextOf(api), earlier);
      expect(calls).toEqual([]);
      expect(result.analyze).toMatchObject({ status: 'error', message: 'The screenshot could not be read.' });
    });

    it('ignores an earlier result of another version of the screen or of its label', async () => {
      for (const changed of [{ sourceHash: 'f'.repeat(64) }, { labelHash: 'f'.repeat(64) }]) {
        const earlier = screen('login', {
          ...sameScreen,
          ...changed,
          analyze: analyzeOk(0.9, 0.9),
          map: mapOk(true),
        });
        const { api, calls } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
        await runScreen(entry, contextOf(api), earlier);
        expect(calls).toEqual(['analyze', 'map']);
      }
    });
  });
});

describe('quality and judge steps', () => {
  const png = Buffer.from('png');
  const rendered = { png, violations: [], targets: [{ name: 'Sign in', width: 100, height: 30 }] };
  const answer = (score: number) => ({ score, reason: 'ok' });
  const outcome = {
    answer: { hierarchy: answer(5), grouping: answer(4), order: answer(4), text: answer(3) },
    inputTokens: 10,
    outputTokens: 5,
    costUsd: null,
    latencyMs: 100,
    retries: 0,
  };

  it('scores the rendered tree and asks the judge', async () => {
    const { api } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    const result = await runScreen(
      entry,
      contextOf(api, {
        render: () => Promise.resolve(rendered),
        compare: () => Promise.resolve(png),
        judge: () => Promise.resolve(outcome),
      }),
    );
    expect(result.quality).toMatchObject({ status: 'ok', targets: 1, smallTargets: 1 });
    expect(result.judge).toMatchObject({ status: 'ok', hierarchy: 5, text: 3, mean: 4 });
  });

  it('skips both steps when Map gave no tree', async () => {
    const { api } = stubApi({ analyze: [analyzeDone], map: [busy] });
    const result = await runScreen(entry, contextOf(api, { render: () => Promise.reject(new Error('no')) }));
    expect(result.quality.status).toBe('skipped');
    expect(result.judge.status).toBe('skipped');
  });

  it('records an error of the judge, and marks a busy provider as busy', async () => {
    const { api } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    const busyError = new AiCallError('error', true, '429');
    const result = await runScreen(
      entry,
      contextOf(api, {
        render: () => Promise.resolve(rendered),
        compare: () => Promise.resolve(png),
        judge: () => Promise.reject(busyError),
      }),
    );
    expect(result.judge).toMatchObject({ status: 'error', attempts: 3 });
    expect(needsRun(result.judge)).toBe(true);
  });

  it('does not mark a timeout of the judge as busy', async () => {
    const { api } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    const result = await runScreen(
      entry,
      contextOf(api, {
        render: () => Promise.resolve(rendered),
        compare: () => Promise.resolve(png),
        judge: () => Promise.reject(new AiCallError('timeout', true, 'The model took too long.')),
      }),
    );
    expect(result.judge).toMatchObject({ status: 'error', message: 'The model took too long.', attempts: 1 });
    expect(needsRun(result.judge)).toBe(false);
  });

  it('records an error when the browser fails', async () => {
    const { api } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    const result = await runScreen(
      entry,
      contextOf(api, { render: () => Promise.reject(new Error('browser closed')) }),
    );
    expect(result.quality).toMatchObject({ status: 'error', message: 'browser closed' });
    expect(result.judge.status).toBe('skipped');
  });
});

describe('needsRun', () => {
  it('is true for a step that never ran and for a busy error only', () => {
    expect(needsRun(undefined)).toBe(true);
    expect(needsRun(failedStep(BUSY_TEXT))).toBe(true);
    expect(needsRun(failedStep('Something else.'))).toBe(false);
    expect(needsRun(mapOk(true))).toBe(false);
  });
});
