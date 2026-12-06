import { readFileSync } from 'node:fs';
import type { Manifest } from '@transpose/manifest';
import type { EvalApi } from './api-client.ts';
import type { DatasetEntry } from './dataset.ts';
import { labelHashOf } from './inputs.ts';
import type { JudgeOutcome } from './judge.ts';
import { meanScore } from './judge.ts';
import type { RenderedScreen } from './render.ts';
import type { JudgeResult, QualityResult, ScreenResult } from './results.ts';
import { scoreQuality } from './scorers/quality-score.ts';
import {
  analyzeStep,
  isBusy,
  mapStep,
  messageOf,
  needsRun,
  untilNotBusy,
  type StepTimeouts,
} from './steps.ts';

export { needsRun, type StepTimeouts } from './steps.ts';

/** What `runScreen` needs. `render`, `compare` and `judge` are missing when the run has no browser or no judge. */
export interface RunContext {
  readonly api: EvalApi;
  readonly manifest: Manifest;
  readonly timeouts: StepTimeouts;
  /** Draws a component tree with the real renderer, at the viewport of the screen. */
  readonly render?: (tree: unknown, viewport: { width: number; height: number }) => Promise<RenderedScreen>;
  /** Puts the original and the rebuilt screen in one picture. */
  readonly compare?: (original: Buffer, rebuilt: Buffer) => Promise<Buffer>;
  /** Asks the judge to score a picture made by `compare`. */
  readonly judge?: (image: Buffer) => Promise<JudgeOutcome>;
  /** Called with each picture that the judge sees, so a person can check the judge (`evals/.judge-images`). */
  readonly keepImage?: (id: string, image: Buffer) => void;
}

const SKIPPED_NO_TREE = { status: 'skipped', reason: 'Map gave no tree.' } as const;

async function qualityStep(
  context: RunContext,
  tree: unknown,
  entry: DatasetEntry,
): Promise<{ result: QualityResult; rendered: RenderedScreen | undefined }> {
  if (context.render === undefined)
    return { result: { status: 'skipped', reason: 'No browser.' }, rendered: undefined };
  try {
    const rendered = await context.render(tree, entry.label.viewport);
    const score = scoreQuality(rendered.violations, rendered.targets);
    return {
      rendered,
      result: {
        status: 'ok',
        seriousViolations: score.seriousViolations,
        violations: rendered.violations.map(
          (violation) => `${violation.id} (${violation.impact ?? 'unknown'})`,
        ),
        targets: rendered.targets.length,
        smallTargets: score.smallTargets.length,
        smallTargetNames: score.smallTargets.slice(0, 5).map((target) => target.name),
      },
    };
  } catch (error) {
    return { result: { status: 'error', message: messageOf(error) }, rendered: undefined };
  }
}

/** The judge failed because the provider said 429 or 503. The message says so, so the run tries again. */
const BUSY_JUDGE = 'The model is busy. The judge could not answer.';

async function judgeStep(
  context: RunContext,
  entry: DatasetEntry,
  rendered: RenderedScreen,
  before: number,
): Promise<JudgeResult> {
  const { compare, judge } = context;
  if (compare === undefined || judge === undefined) return { status: 'skipped', reason: 'No judge.' };
  const attempt = async (): Promise<JudgeResult> => {
    try {
      const picture = await compare(readFileSync(entry.imagePath), rendered.png);
      context.keepImage?.(entry.label.id, picture);
      const outcome = await judge(picture);
      const { answer } = outcome;
      return {
        status: 'ok',
        hierarchy: answer.hierarchy.score,
        grouping: answer.grouping.score,
        order: answer.order.score,
        text: answer.text.score,
        mean: meanScore(answer),
        reasons: {
          hierarchy: answer.hierarchy.reason,
          grouping: answer.grouping.reason,
          order: answer.order.reason,
          text: answer.text.reason,
        },
        inputTokens: outcome.inputTokens,
        outputTokens: outcome.outputTokens,
        costUsd: outcome.costUsd,
        modelMs: outcome.latencyMs,
        retries: outcome.retries,
        attempts: 1,
      };
    } catch (error) {
      const retryable =
        typeof error === 'object' && error !== null && 'retryable' in error && error.retryable === true;
      return { status: 'error', message: retryable ? BUSY_JUDGE : messageOf(error), attempts: 1 };
    }
  };
  const result = await untilNotBusyJudge(attempt, context.timeouts, before);
  return result;
}

async function untilNotBusyJudge(
  attempt: () => Promise<JudgeResult>,
  timeouts: StepTimeouts,
  before: number,
): Promise<JudgeResult> {
  const result = await untilNotBusy(attempt, timeouts, before);
  return result;
}

/**
 * Runs the steps of one screen and scores each: Analyze on the screenshot, Map on the plan made from the label (see `treeFromLabel`),
 * the quality floor on the rendered tree, and the visual judge on the original next to the rendered tree.
 * A step that fails does not stop the run: its result says `error`.
 * A step of `previous` is kept, unless it never ran or ended because the model was busy.
 * `previous` is used only when the screen and its label are the same.
 */
export async function runScreen(
  entry: DatasetEntry,
  context: RunContext,
  previous?: ScreenResult,
): Promise<ScreenResult> {
  const labelHash = labelHashOf(entry.label);
  const keep =
    previous?.sourceHash === entry.label.sourceHash && previous.labelHash === labelHash
      ? previous
      : undefined;
  const { api, manifest, timeouts } = context;
  const analyze =
    keep !== undefined && !needsRun(keep.analyze)
      ? keep.analyze
      : await untilNotBusy(
          () => analyzeStep(entry, api, timeouts.analyzeMs),
          timeouts,
          keep?.analyze.attempts ?? 0,
        );
  const map =
    keep !== undefined && !needsRun(keep.map)
      ? keep.map
      : await untilNotBusy(
          () => mapStep(entry, api, manifest, timeouts.mapMs),
          timeouts,
          keep?.map.attempts ?? 0,
        );

  const tree = map.status === 'ok' ? map.tree : undefined;
  const mapChanged = keep === undefined || keep.map !== map;
  let quality: QualityResult = keep?.quality ?? SKIPPED_NO_TREE;
  let rendered: RenderedScreen | undefined;
  if (tree === undefined) quality = SKIPPED_NO_TREE;
  else if (mapChanged || needsRun(quality)) {
    ({ result: quality, rendered } = await qualityStep(context, tree, entry));
  }
  let judge: JudgeResult = keep?.judge ?? SKIPPED_NO_TREE;
  if (tree === undefined) judge = SKIPPED_NO_TREE;
  else if (mapChanged || needsRun(judge)) {
    const before = keep?.judge.status === 'ok' || keep?.judge.status === 'error' ? keep.judge.attempts : 0;
    if (rendered === undefined && quality.status === 'ok' && context.render !== undefined) {
      rendered = (await qualityStep(context, tree, entry)).rendered;
    }
    judge =
      rendered === undefined
        ? { status: 'skipped', reason: 'The tree could not be drawn.' }
        : await judgeStep(context, entry, rendered, before);
  }
  return { id: entry.label.id, sourceHash: entry.label.sourceHash, labelHash, analyze, map, quality, judge };
}

export { isBusy };
