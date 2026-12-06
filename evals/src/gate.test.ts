import { describe, expect, it } from 'vitest';
import { checkResults } from './gate.ts';
import { analyzeOk, mapOk, results, screen } from './result-fixtures.ts';
import type { Thresholds } from './thresholds.ts';

const thresholds: Thresholds = {
  note: 'n',
  target: { analyzeRecall: 0.85, analyzePrecision: 0.8, mapValidity: 1 },
  floor: { analyzeRecall: 0.8, analyzePrecision: 0.7, mapValidity: 1 },
};
const promptVersions = { analyze: '1', map: '2' };
const dataset = [
  { id: 'a', sourceHash: 'a'.padEnd(64, '0') },
  { id: 'b', sourceHash: 'b'.padEnd(64, '0') },
];

describe('checkResults', () => {
  it('passes a file that is above the floor, with the same prompts and screens', () => {
    expect(
      checkResults({ results: results([screen('a'), screen('b')]), thresholds, promptVersions, dataset }),
    ).toEqual([]);
  });

  it('passes a result between the floor and the target', () => {
    const between = results([
      screen('a', { analyze: analyzeOk(0.82, 0.75) }),
      screen('b', { analyze: analyzeOk(0.82, 0.75) }),
    ]);
    expect(checkResults({ results: between, thresholds, promptVersions, dataset })).toEqual([]);
  });

  it('fails when recall or validity is below the floor', () => {
    const bad = results([screen('a', { analyze: analyzeOk(0.5, 0.5), map: mapOk(false) }), screen('b')]);
    const problems = checkResults({ results: bad, thresholds, promptVersions, dataset });
    expect(problems).toEqual([
      'Analyze recall is 75.0%. The floor is 80.0%.',
      'Map validity is 50.0%. The floor is 100.0%.',
    ]);
  });

  it('fails when a prompt changed after the run', () => {
    const problems = checkResults({
      results: results([screen('a'), screen('b')]),
      thresholds,
      promptVersions: { analyze: '2', map: '2' },
      dataset,
    });
    expect(problems).toEqual([
      'The prompt "analyze" is version 2 now, and the run used 1. Run the eval again.',
    ]);
  });

  it('fails when a prompt is new or removed', () => {
    const problems = checkResults({
      results: results([screen('a'), screen('b')]),
      thresholds,
      promptVersions: { ...promptVersions, edit: '1' },
      dataset,
    });
    expect(problems).toEqual([
      'The prompt "edit" is version 1 now, and the run used missing. Run the eval again.',
    ]);
  });

  it('fails when a screen is missing, or has another source', () => {
    const problems = checkResults({
      results: results([screen('a', { sourceHash: 'x'.repeat(64) })]),
      thresholds,
      promptVersions,
      dataset,
    });
    expect(problems).toEqual([
      'The screen "a" changed after the run. Run the eval again.',
      'The results have no screen "b".',
    ]);
  });

  it('fails when the results have a screen that is not in the dataset', () => {
    const problems = checkResults({
      results: results([screen('a'), screen('b'), screen('c')]),
      thresholds,
      promptVersions,
      dataset,
    });
    expect(problems).toEqual(['The results have a screen "c" that is not in the dataset.']);
  });
});

describe('checkResults on precision', () => {
  it('fails when precision is below the floor', () => {
    const low = results([
      screen('a', { analyze: analyzeOk(1, 0.5) }),
      screen('b', { analyze: analyzeOk(1, 0.5) }),
    ]);
    expect(checkResults({ results: low, thresholds, promptVersions, dataset })).toEqual([
      'Analyze precision is 50.0%. The floor is 70.0%.',
    ]);
  });
});
