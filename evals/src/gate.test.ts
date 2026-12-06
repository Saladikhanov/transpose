import { describe, expect, it } from 'vitest';
import { checkResults, type GateInput } from './gate.ts';
import { analyzeOk, mapOk, PROMPTS, results, screen } from './result-fixtures.ts';
import type { Thresholds } from './thresholds.ts';

const thresholds: Thresholds = {
  note: 'n',
  target: { analyzeRecall: 0.85, analyzePrecision: 0.8, mapValidity: 1 },
  floor: { analyzeRecall: 0.8, analyzePrecision: 0.7, mapValidity: 1 },
};
const dataset = ['a', 'b'].map((id) => ({
  id,
  sourceHash: id.padEnd(64, '0'),
  labelHash: id.padEnd(64, '1'),
}));
const MANIFEST_HASH = 'm'.repeat(64);

function gate(overrides: Partial<GateInput> = {}): string[] {
  return checkResults({
    results: results([screen('a'), screen('b')]),
    thresholds,
    prompts: PROMPTS,
    manifestHash: MANIFEST_HASH,
    dataset,
    ...overrides,
  });
}

describe('checkResults, quality and judge', () => {
  it('fails when a screen with a tree has no quality or judge result', () => {
    const skipped = { status: 'skipped', reason: 'No browser.' } as const;
    const problems = gate({
      results: results([screen('a', { quality: skipped }), screen('b', { judge: skipped })]),
    });
    expect(problems).toEqual([
      'The screen "a" has no quality result, or it ended because the model was busy. Run the eval again.',
      'The screen "b" has no judge result, or it ended because the model was busy. Run the eval again.',
    ]);
  });
});

describe('checkResults', () => {
  it('passes a file that is above the floor, with the same prompts, manifest and screens', () => {
    expect(gate()).toEqual([]);
  });

  it('passes a result between the floor and the target', () => {
    const between = results([
      screen('a', { analyze: analyzeOk(0.82, 0.75) }),
      screen('b', { analyze: analyzeOk(0.82, 0.75) }),
    ]);
    expect(gate({ results: between })).toEqual([]);
  });

  it('fails when recall or validity is below the floor', () => {
    const bad = results([screen('a', { analyze: analyzeOk(0.5, 0.5), map: mapOk(false) }), screen('b')]);
    expect(gate({ results: bad })).toEqual([
      'Analyze recall is 75.0%. The floor is 80.0%.',
      'Map validity is 50.0%. The floor is 100.0%.',
    ]);
  });

  it('fails when precision is below the floor', () => {
    const low = results([
      screen('a', { analyze: analyzeOk(1, 0.5) }),
      screen('b', { analyze: analyzeOk(1, 0.5) }),
    ]);
    expect(gate({ results: low })).toEqual(['Analyze precision is 50.0%. The floor is 70.0%.']);
  });

  it('fails when the version of a prompt changed after the run', () => {
    const prompts = { ...PROMPTS, analyze: { version: '2', hash: 'c'.repeat(64) } };
    expect(gate({ prompts })).toEqual([
      'The prompt "analyze" is version 2 now, and the run used 1. Run the eval again.',
    ]);
  });

  it('fails when the text of a prompt changed and its version did not', () => {
    const prompts = { ...PROMPTS, map: { version: '2', hash: 'c'.repeat(64) } };
    expect(gate({ prompts })).toEqual([
      'The text of the prompt "map" changed, and its version did not. Change the version, and run the eval again.',
    ]);
  });

  it('fails when a prompt is new or removed', () => {
    const prompts = { ...PROMPTS, edit: { version: '1', hash: 'd'.repeat(64) } };
    expect(gate({ prompts })).toEqual([
      'The prompt "edit" is version 1 now, and the run used missing. Run the eval again.',
    ]);
  });

  it('fails when the manifest changed after the run', () => {
    expect(gate({ manifestHash: 'x'.repeat(64) })).toEqual([
      'The manifest of the design system changed after the run. Run the eval again.',
    ]);
  });

  it('fails when a screen is missing, or its HTML changed', () => {
    const changed = results([screen('a', { sourceHash: 'x'.repeat(64) })]);
    expect(gate({ results: changed })).toEqual([
      'The screen "a" changed after the run. Run the eval again.',
      'The results have no screen "b".',
    ]);
  });

  it('fails when only the label of a screen changed', () => {
    const changed = results([screen('a', { labelHash: 'x'.repeat(64) }), screen('b')]);
    expect(gate({ results: changed })).toEqual(['The screen "a" changed after the run. Run the eval again.']);
  });

  it('fails when the results have a screen that is not in the dataset', () => {
    expect(gate({ results: results([screen('a'), screen('b'), screen('c')]) })).toEqual([
      'The results have a screen "c" that is not in the dataset.',
    ]);
  });
});
