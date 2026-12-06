import type { AnalyzeResult, MapResult, Results, ScreenResult } from './results.ts';

const usage = {
  inputTokens: 100,
  outputTokens: 10,
  costUsd: 0.01,
  modelMs: 1000,
  repairs: 0,
  retries: 0,
  attempts: 1,
};

/** A step that ended with an error. For tests. */
export function failedStep(message: string): MapResult & AnalyzeResult {
  return {
    status: 'error',
    ...usage,
    costUsd: null,
    inputTokens: null,
    outputTokens: null,
    modelMs: 0,
    message,
  };
}

/** The prompts of a results file. For tests. */
export const PROMPTS = {
  analyze: { version: '1', hash: 'a'.repeat(64) },
  map: { version: '2', hash: 'b'.repeat(64) },
};

/** An Analyze result with the given recall and precision. For tests. */
export function analyzeOk(recall: number, precision: number): AnalyzeResult {
  return {
    status: 'ok',
    ...usage,
    expected: 10,
    found: 10,
    matched: 9,
    recall,
    precision,
    missed: [],
    extra: [],
  };
}

/** A Map result. For tests. */
export function mapOk(valid: boolean, errorCount = 0): MapResult {
  return { status: 'ok', ...usage, valid, errorCount, errors: [], fallback: !valid };
}

/** A screen result that passes. For tests. */
export function screen(id: string, overrides: Partial<ScreenResult> = {}): ScreenResult {
  return {
    id,
    sourceHash: id.padEnd(64, '0'),
    labelHash: id.padEnd(64, '1'),
    analyze: analyzeOk(1, 1),
    map: mapOk(true),
    ...overrides,
  };
}

/** A results file for the given screens. For tests. */
export function results(screens: readonly ScreenResult[], overrides: Partial<Results> = {}): Results {
  return {
    version: 1,
    date: '2026-12-06',
    provider: 'google',
    models: { analyze: 'm1', map: 'm2' },
    prompts: PROMPTS,
    manifestHash: 'm'.repeat(64),
    screens: [...screens],
    ...overrides,
  };
}
