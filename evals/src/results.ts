import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resultsSchema, type Results } from './results-schema.ts';

export { resultsSchema } from './results-schema.ts';
export type {
  AnalyzeResult,
  JudgeResult,
  MapResult,
  QualityResult,
  Results,
  ScreenResult,
} from './results-schema.ts';

/** The folder with the committed results files. */
export const RESULTS_DIR = fileURLToPath(new URL('../results', import.meta.url));

/** The numbers for one run. A step that ended with an error counts as 0 recall, 0 precision, and not valid. */
export interface Summary {
  readonly screens: number;
  readonly analyzeRecall: number;
  readonly analyzePrecision: number;
  readonly analyzeErrors: number;
  /** The number of steps that ran more than once, because the model was busy. */
  readonly retriedSteps: number;
  readonly mapValidity: number;
  readonly mapMeanErrors: number;
  readonly mapErrors: number;
  readonly analyzeMeanRepairs: number;
  readonly mapMeanRepairs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** The sum of the known costs. Null when no call has a price. */
  readonly costUsd: number | null;
  readonly analyzeMeanModelMs: number;
  readonly mapMeanModelMs: number;
  /** The mean of the judge scores (1 to 5) of the screens that were judged. Null when no screen was judged. */
  readonly judgeMean: number | null;
  readonly judgeScreens: number;
  readonly judgeErrors: number;
  /** The sum, over the rendered screens, of the axe rules with impact serious or critical. */
  readonly seriousViolations: number;
  readonly renderedScreens: number;
  readonly screensWithSmallTargets: number;
  readonly smallTargets: number;
}

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((total, value) => total + value, 0) / values.length;
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** Averages over screens (each screen counts the same, whatever its number of elements). */
export function summarize(results: Results): Summary {
  const { screens } = results;
  const steps = screens.flatMap((screen) => [screen.analyze, screen.map]);
  const judged = screens.flatMap((screen) => (screen.judge.status === 'ok' ? [screen.judge] : []));
  const rendered = screens.flatMap((screen) => (screen.quality.status === 'ok' ? [screen.quality] : []));
  const judgeCosts = judged.map((judge) => judge.costUsd);
  const costs = [...steps.map((step) => step.costUsd), ...judgeCosts].filter(
    (cost): cost is number => cost !== null,
  );
  return {
    screens: screens.length,
    analyzeRecall: mean(screens.map((s) => (s.analyze.status === 'ok' ? s.analyze.recall : 0))),
    analyzePrecision: mean(screens.map((s) => (s.analyze.status === 'ok' ? s.analyze.precision : 0))),
    analyzeErrors: screens.filter((s) => s.analyze.status === 'error').length,
    retriedSteps: steps.filter((step) => step.attempts > 1).length,
    mapValidity: mean(screens.map((s) => (s.map.status === 'ok' && s.map.valid ? 1 : 0))),
    mapMeanErrors: mean(screens.map((s) => (s.map.status === 'ok' ? s.map.errorCount : 0))),
    mapErrors: screens.filter((s) => s.map.status === 'error').length,
    analyzeMeanRepairs: mean(screens.map((s) => s.analyze.repairs)),
    mapMeanRepairs: mean(screens.map((s) => s.map.repairs)),
    inputTokens: sum([...steps, ...judged].map((step) => step.inputTokens ?? 0)),
    outputTokens: sum([...steps, ...judged].map((step) => step.outputTokens ?? 0)),
    costUsd: costs.length === 0 ? null : sum(costs),
    analyzeMeanModelMs: mean(screens.map((s) => s.analyze.modelMs)),
    mapMeanModelMs: mean(screens.map((s) => s.map.modelMs)),
    judgeMean: judged.length === 0 ? null : mean(judged.map((judge) => judge.mean)),
    judgeScreens: judged.length,
    judgeErrors: screens.filter((s) => s.judge.status === 'error').length,
    seriousViolations: sum(rendered.map((quality) => quality.seriousViolations)),
    renderedScreens: rendered.length,
    screensWithSmallTargets: rendered.filter((quality) => quality.smallTargets > 0).length,
    smallTargets: sum(rendered.map((quality) => quality.smallTargets)),
  };
}

/** Reads and checks one results file. */
export function readResults(path: string): Results {
  const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const version = typeof data === 'object' && data !== null && 'version' in data ? data.version : undefined;
  if (version !== 2) {
    throw new Error(`The results file ${path} has an old format. Run the eval again with --fresh.`);
  }
  return resultsSchema.parse(data);
}

/** Writes a results file with the screens in the order of their ids. */
export function writeResults(path: string, results: Results): void {
  const sorted = { ...results, screens: [...results.screens].sort((a, b) => a.id.localeCompare(b.id)) };
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`);
}

/** The path of the newest results file of a provider and an Analyze model, or undefined. A run that goes on after midnight keeps writing to this file. */
export function earlierResultsPath(
  provider: string,
  model: string,
  directory: string = RESULTS_DIR,
): string | undefined {
  if (!existsSync(directory)) return undefined;
  const name = readdirSync(directory)
    .filter((file) => file.endsWith(`-${provider}-${model}.json`))
    .sort()
    .at(-1);
  return name === undefined ? undefined : join(directory, name);
}

/** The path of the newest results file (the last name, because names start with the date), or undefined when there is none. */
export function latestResultsPath(directory: string = RESULTS_DIR): string | undefined {
  if (!existsSync(directory)) return undefined;
  const name = readdirSync(directory)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .at(-1);
  return name === undefined ? undefined : join(directory, name);
}
