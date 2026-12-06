import { semanticTreeSchema } from '@transpose/events';
import type { Manifest } from '@transpose/manifest';
import type { EvalApi } from './api-client.ts';
import type { DatasetEntry } from './dataset.ts';
import type { AnalyzeResult, JudgeResult, MapResult, QualityResult } from './results.ts';
import { scoreAnalyze } from './scorers/analyze-score.ts';
import { scoreMap } from './scorers/map-score.ts';
import { foldEvents, type StepOutcome } from './step-outcome.ts';
import { treeFromLabel } from './tree-from-label.ts';

/** How long one step may run, in milliseconds, and how a step that gets "busy" is tried again. */
export interface StepTimeouts {
  readonly analyzeMs: number;
  readonly mapMs: number;
  /** How long to wait before a step is tried again after the model said it is busy. */
  readonly busyWaitMs: number;
  /** How many times a step is tried when the model says it is busy. */
  readonly busyAttempts: number;
}

export const usageOf = (outcome: StepOutcome) => ({
  inputTokens: outcome.inputTokens,
  outputTokens: outcome.outputTokens,
  costUsd: outcome.costUsd,
  modelMs: outcome.modelMs,
  repairs: outcome.repairs,
  retries: outcome.retries,
  attempts: 1,
});

export const NO_USAGE = {
  inputTokens: null,
  outputTokens: null,
  costUsd: null,
  modelMs: 0,
  repairs: 0,
  retries: 0,
  attempts: 1,
};

/** The text that the API gives when the provider answers 429 or 503 (the free tier allows 15 requests a minute). */
const BUSY_MESSAGE = 'The model is busy';

export const isBusy = (result: { readonly status: string; readonly message?: string }): boolean =>
  result.status === 'error' && (result.message?.includes(BUSY_MESSAGE) ?? false);

/** The component tree in a results file. It is JSON, because it came over the network. */
type MapResultTree = Extract<MapResult, { status: 'ok' }>['tree'];

/** True when a step must run: it never ran, or it ended because the model was busy. A step with any other error is kept, so a real failure stays in the results. */
export const needsRun = (
  step: AnalyzeResult | MapResult | QualityResult | JudgeResult | undefined,
): boolean => step === undefined || step.status === 'skipped' || isBusy(step);

/**
 * Runs a step again, after a wait, while the model is busy. Returns the last result.
 * `attempts` counts every try of the step, also the tries of earlier runs (`before`).
 */
export async function untilNotBusy<Result extends AnalyzeResult | MapResult | JudgeResult>(
  attempt: () => Promise<Result>,
  timeouts: StepTimeouts,
  before: number,
): Promise<Result> {
  let tries = 1;
  let result = await attempt();
  while (tries < timeouts.busyAttempts && isBusy(result)) {
    await new Promise((resolve) => setTimeout(resolve, timeouts.busyWaitMs));
    tries += 1;
    result = await attempt();
  }
  return { ...result, attempts: before + tries };
}

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export async function analyzeStep(
  entry: DatasetEntry,
  api: EvalApi,
  timeoutMs: number,
): Promise<AnalyzeResult> {
  try {
    const ids = await api.upload(entry.imagePath);
    const outcome = foldEvents(await api.runStep(ids, 'analyze', timeoutMs), 'analyze');
    const parsed = semanticTreeSchema.safeParse(outcome.tree);
    if (!parsed.success)
      return { status: 'error', ...usageOf(outcome), message: outcome.error ?? 'No valid tree.' };
    const score = scoreAnalyze(entry.label, parsed.data);
    return {
      status: 'ok',
      ...usageOf(outcome),
      expected: score.expected,
      found: score.found,
      matched: score.matched,
      recall: score.recall,
      precision: score.precision,
      missed: score.missed.map(({ kind, text }) => ({ kind, text })),
      extra: score.extra.map(({ kind, text }) => ({ kind, text })),
    };
  } catch (error) {
    return { status: 'error', ...NO_USAGE, message: messageOf(error) };
  }
}

export async function mapStep(
  entry: DatasetEntry,
  api: EvalApi,
  manifest: Manifest,
  timeoutMs: number,
): Promise<MapResult> {
  try {
    const ids = await api.upload(entry.imagePath);
    await api.approvePlan(ids, treeFromLabel(entry.label));
    const outcome = foldEvents(await api.runStep(ids, 'map', timeoutMs), 'map');
    if (outcome.tree === undefined)
      return { status: 'error', ...usageOf(outcome), message: outcome.error ?? 'No tree.' };
    const score = scoreMap({
      tree: outcome.tree,
      manifest,
      repairs: outcome.repairs,
      fallback: outcome.fallback,
    });
    return {
      status: 'ok',
      ...usageOf(outcome),
      valid: score.valid,
      errorCount: score.errorCount,
      errors: score.errors.slice(0, 5).map((error) => `${error.path}: ${error.message}`),
      fallback: score.fallback,
      tree: outcome.tree as MapResultTree,
    };
  } catch (error) {
    return { status: 'error', ...NO_USAGE, message: messageOf(error) };
  }
}
