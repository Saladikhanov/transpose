import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** The folder with the committed results files. */
export const RESULTS_DIR = fileURLToPath(new URL('../results', import.meta.url));

const nullableNumber = z.number().nullable();
const usageFields = {
  inputTokens: nullableNumber,
  outputTokens: nullableNumber,
  costUsd: nullableNumber,
  modelMs: z.number(),
  repairs: z.number().int(),
  retries: z.number().int(),
  /** How many times the step ran until it ended, over all runs. A step that got "busy" and ran again has more than 1. */
  attempts: z.number().int().min(1),
};
const elementNote = z.strictObject({ kind: z.string(), text: z.string() });

const analyzeResultSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('ok'),
    ...usageFields,
    expected: z.number().int(),
    found: z.number().int(),
    matched: z.number().int(),
    recall: z.number(),
    precision: z.number(),
    missed: z.array(elementNote),
    extra: z.array(elementNote),
  }),
  z.strictObject({ status: z.literal('error'), ...usageFields, message: z.string() }),
]);

const mapResultSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('ok'),
    ...usageFields,
    valid: z.boolean(),
    errorCount: z.number().int(),
    errors: z.array(z.string()),
    fallback: z.boolean(),
  }),
  z.strictObject({ status: z.literal('error'), ...usageFields, message: z.string() }),
]);

const screenResultSchema = z.strictObject({
  id: z.string().min(1),
  sourceHash: z.string().length(64),
  labelHash: z.string().length(64),
  analyze: analyzeResultSchema,
  map: mapResultSchema,
});

/** One run of the eval: what ran, and the result for each screen. Numbers for the whole run come from {@link summarize}. */
export const resultsSchema = z.strictObject({
  version: z.literal(1),
  date: z.iso.date(),
  provider: z.string().min(1),
  models: z.strictObject({ analyze: z.string().min(1), map: z.string().min(1) }),
  prompts: z.record(z.string(), z.strictObject({ version: z.string(), hash: z.string().length(64) })),
  manifestHash: z.string().length(64),
  screens: z.array(screenResultSchema),
});

export type Results = z.infer<typeof resultsSchema>;
export type ScreenResult = z.infer<typeof screenResultSchema>;
export type AnalyzeResult = z.infer<typeof analyzeResultSchema>;
export type MapResult = z.infer<typeof mapResultSchema>;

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
}

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((total, value) => total + value, 0) / values.length;
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** Averages over screens (each screen counts the same, whatever its number of elements). */
export function summarize(results: Results): Summary {
  const { screens } = results;
  const steps = screens.flatMap((screen) => [screen.analyze, screen.map]);
  const costs = steps.map((step) => step.costUsd).filter((cost): cost is number => cost !== null);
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
    inputTokens: sum(steps.map((step) => step.inputTokens ?? 0)),
    outputTokens: sum(steps.map((step) => step.outputTokens ?? 0)),
    costUsd: costs.length === 0 ? null : sum(costs),
    analyzeMeanModelMs: mean(screens.map((s) => s.analyze.modelMs)),
    mapMeanModelMs: mean(screens.map((s) => s.map.modelMs)),
  };
}

/** Reads and checks one results file. */
export function readResults(path: string): Results {
  return resultsSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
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
