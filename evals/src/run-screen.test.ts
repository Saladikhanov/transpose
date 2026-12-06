import type { Manifest } from '@transpose/manifest';
import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import type { StreamEvent } from '@transpose/events';
import { describe, expect, it } from 'vitest';
import type { EvalApi, ScreenIds } from './api-client.ts';
import { loadDataset } from './dataset.ts';
import { analyzeOk, mapOk, screen } from './result-fixtures.ts';
import { runScreen } from './run-screen.ts';
import { treeFromLabel } from './tree-from-label.ts';

const manifest = manifestJson as unknown as Manifest;
const entry = loadDataset().find((candidate) => candidate.label.id === 'login');
if (entry === undefined) throw new Error('The login screen is missing.');
const IDS: ScreenIds = {
  projectId: '3f1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a11',
  screenId: '9b1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a22',
};
const SCREEN_ID = IDS.screenId;
const fast = { analyzeMs: 1000, mapMs: 1000, busyWaitMs: 1, busyAttempts: 3 };

const busy: StreamEvent[] = [
  { id: 0, type: 'error', message: 'The model is busy. Try again in a minute.', retryable: true },
];
const analyzeDone: StreamEvent[] = [
  {
    id: 0,
    type: 'screen.done',
    screenId: SCREEN_ID,
    tree: treeFromLabel(entry.label),
  } as unknown as StreamEvent,
];
const validTree = {
  component: 'Stack',
  props: { gap: '4' },
  children: [{ component: 'Heading', props: { level: 1 }, children: ['Sign in'] }],
};
const mapDone: StreamEvent[] = [
  { id: 0, type: 'map.done', screenId: SCREEN_ID, tree: validTree, fallback: false },
];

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
    const result = await runScreen(entry, api, manifest, fast);
    expect(result.analyze).toMatchObject({ status: 'ok', recall: 1, precision: 1 });
    expect(result.map).toMatchObject({ status: 'ok', valid: true, errorCount: 0 });
    expect(result.sourceHash).toBe(entry.label.sourceHash);
  });

  it('tries a step again while the model is busy, and then succeeds', async () => {
    const { api, calls } = stubApi({ analyze: [analyzeDone], map: [busy, busy, mapDone] });
    const result = await runScreen(entry, api, manifest, fast);
    expect(result.map.status).toBe('ok');
    expect(calls.filter((call) => call === 'map')).toHaveLength(3);
  });

  it('gives up after the attempts, and records the error', async () => {
    const { api, calls } = stubApi({ analyze: [analyzeDone], map: [busy] });
    const result = await runScreen(entry, api, manifest, fast);
    expect(result.map).toMatchObject({
      status: 'error',
      message: 'The model is busy. Try again in a minute.',
    });
    expect(calls.filter((call) => call === 'map')).toHaveLength(3);
  });

  it('does not try again for an error that is not "busy"', async () => {
    const other: StreamEvent[] = [
      { id: 0, type: 'error', message: 'Something went wrong on our side. Try again.', retryable: true },
    ];
    const { api, calls } = stubApi({ analyze: [other], map: [mapDone] });
    const result = await runScreen(entry, api, manifest, fast);
    expect(result.analyze.status).toBe('error');
    expect(calls.filter((call) => call === 'analyze')).toHaveLength(1);
  });

  it('records an error when the request itself fails', async () => {
    const api = {
      upload: () => Promise.reject(new Error('connect ECONNREFUSED')),
      approvePlan: () => Promise.resolve(),
      runStep: () => Promise.resolve([]),
    } as unknown as EvalApi;
    const result = await runScreen(entry, api, manifest, fast);
    expect(result.analyze).toMatchObject({ status: 'error', message: 'connect ECONNREFUSED' });
  });

  it('keeps a step that was ok in the earlier run and repeats only the step that failed', async () => {
    const earlier = screen('login', {
      sourceHash: entry.label.sourceHash,
      analyze: analyzeOk(0.9, 0.9),
      map: {
        status: 'error',
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        modelMs: 0,
        repairs: 0,
        retries: 0,
        message: 'The model is busy.',
      },
    });
    const { api, calls } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    const result = await runScreen(entry, api, manifest, fast, earlier);
    expect(calls).toEqual(['map']);
    expect(result.analyze).toMatchObject({ recall: 0.9 });
    expect(result.map).toMatchObject({ status: 'ok', valid: true });
  });

  it('ignores an earlier result of another version of the screen', async () => {
    const earlier = screen('login', {
      sourceHash: 'f'.repeat(64),
      analyze: analyzeOk(0.9, 0.9),
      map: mapOk(true),
    });
    const { api, calls } = stubApi({ analyze: [analyzeDone], map: [mapDone] });
    await runScreen(entry, api, manifest, fast, earlier);
    expect(calls).toEqual(['analyze', 'map']);
  });
});
