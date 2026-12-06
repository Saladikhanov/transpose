import type {
  AnalyzeResult,
  JudgeResult,
  MapResult,
  QualityResult,
  Results,
  ScreenResult,
} from './results.ts';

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
  judge: { version: '1', hash: 'c'.repeat(64) },
  'judge-request': { version: '1', hash: 'd'.repeat(64) },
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
  return { status: 'ok', ...usage, valid, errorCount, errors: [], fallback: !valid, tree: {} };
}

export const qualityOk: QualityResult = {
  status: 'ok',
  seriousViolations: 0,
  violations: [],
  targets: 3,
  smallTargets: 0,
  smallTargetNames: [],
};

export const judgeOk: Extract<JudgeResult, { status: 'ok' }> = {
  status: 'ok',
  hierarchy: 4,
  grouping: 4,
  order: 4,
  text: 4,
  mean: 4,
  reasons: { hierarchy: 'r', grouping: 'r', order: 'r', text: 'r' },
  inputTokens: 100,
  outputTokens: 10,
  costUsd: 0.01,
  modelMs: 1000,
  retries: 0,
  attempts: 1,
};

/** A screen result that passes. For tests. */
export function screen(id: string, overrides: Partial<ScreenResult> = {}): ScreenResult {
  return {
    id,
    sourceHash: id.padEnd(64, '0'),
    labelHash: id.padEnd(64, '1'),
    analyze: analyzeOk(1, 1),
    map: mapOk(true),
    quality: qualityOk,
    judge: judgeOk,
    ...overrides,
  };
}

/** A results file for the given screens. For tests. */
export function results(screens: readonly ScreenResult[], overrides: Partial<Results> = {}): Results {
  return {
    version: 1,
    date: '2026-12-06',
    provider: 'google',
    models: { analyze: 'm1', map: 'm2', judge: 'm3' },
    prompts: PROMPTS,
    manifestHash: 'm'.repeat(64),
    screens: [...screens],
    ...overrides,
  };
}
