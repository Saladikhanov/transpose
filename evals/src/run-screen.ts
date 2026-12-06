import { semanticTreeSchema } from '@transpose/events';
import type { Manifest } from '@transpose/manifest';
import type { EvalApi } from './api-client.ts';
import type { DatasetEntry } from './dataset.ts';
import { labelHashOf } from './inputs.ts';
import type { AnalyzeResult, MapResult, ScreenResult } from './results.ts';
import { scoreAnalyze } from './scorers/analyze-score.ts';
import { scoreMap } from './scorers/map-score.ts';
import { foldEvents, type StepOutcome } from './step-outcome.ts';
import { treeFromLabel } from './tree-from-label.ts';

/** How long one step may run, in milliseconds. */
export interface StepTimeouts {
  readonly analyzeMs: number;
  readonly mapMs: number;
  /** How long to wait before a step is tried again after the model said it is busy. */
  readonly busyWaitMs: number;
  /** How many times a step is tried when the model says it is busy. */
  readonly busyAttempts: number;
}

const usageOf = (outcome: StepOutcome) => ({
  inputTokens: outcome.inputTokens,
  outputTokens: outcome.outputTokens,
  costUsd: outcome.costUsd,
  modelMs: outcome.modelMs,
  repairs: outcome.repairs,
  retries: outcome.retries,
  attempts: 1,
});

const NO_USAGE = {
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

const isBusy = (result: AnalyzeResult | MapResult): boolean =>
  result.status === 'error' && result.message.includes(BUSY_MESSAGE);

/** True when a step must run: it never ran, or it ended because the model was busy. A step with any other error is kept, so a real failure stays in the results. */
export const needsRun = (step: AnalyzeResult | MapResult | undefined): boolean =>
  step === undefined || isBusy(step);

/**
 * Runs a step again, after a wait, while the model is busy. Returns the last result.
 * `attempts` counts every try of the step, also the tries of earlier runs (`before`).
 */
async function untilNotBusy<Result extends AnalyzeResult | MapResult>(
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

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function analyzeStep(entry: DatasetEntry, api: EvalApi, timeoutMs: number): Promise<AnalyzeResult> {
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

async function mapStep(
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
    };
  } catch (error) {
    return { status: 'error', ...NO_USAGE, message: messageOf(error) };
  }
}

/**
 * Runs Analyze on the screenshot, and Map on the plan made from the label (see `treeFromLabel`), and scores both.
 * A step that fails does not stop the run: its result says `error`.
 * A step of `previous` is kept, unless it ended because the model was busy. So a second run repeats only the steps that never ran or got "busy".
 * `previous` is used only when the screen and its label are the same.
 */
export async function runScreen(
  entry: DatasetEntry,
  api: EvalApi,
  manifest: Manifest,
  timeouts: StepTimeouts,
  previous?: ScreenResult,
): Promise<ScreenResult> {
  const labelHash = labelHashOf(entry.label);
  const keep =
    previous?.sourceHash === entry.label.sourceHash && previous.labelHash === labelHash
      ? previous
      : undefined;
  const analyze = needsRun(keep?.analyze)
    ? await untilNotBusy(
        () => analyzeStep(entry, api, timeouts.analyzeMs),
        timeouts,
        keep?.analyze.attempts ?? 0,
      )
    : (keep?.analyze as AnalyzeResult);
  const map = needsRun(keep?.map)
    ? await untilNotBusy(
        () => mapStep(entry, api, manifest, timeouts.mapMs),
        timeouts,
        keep?.map.attempts ?? 0,
      )
    : (keep?.map as MapResult);
  return { id: entry.label.id, sourceHash: entry.label.sourceHash, labelHash, analyze, map };
}
