import { z } from 'zod';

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
    /** The component tree that Map gave. The quality floor and the judge use it, so they can run again without Map. */
    tree: z.json(),
  }),
  z.strictObject({ status: z.literal('error'), ...usageFields, message: z.string() }),
]);

const skipped = z.strictObject({ status: z.literal('skipped'), reason: z.string() });

const qualityResultSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('ok'),
    seriousViolations: z.number().int(),
    violations: z.array(z.string()),
    targets: z.number().int(),
    smallTargets: z.number().int(),
    smallTargetNames: z.array(z.string()),
  }),
  z.strictObject({ status: z.literal('error'), message: z.string() }),
  skipped,
]);

const judgeItem = z.number().int().min(1).max(5);

const judgeResultSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('ok'),
    hierarchy: judgeItem,
    grouping: judgeItem,
    order: judgeItem,
    text: judgeItem,
    mean: z.number(),
    reasons: z.strictObject({
      hierarchy: z.string(),
      grouping: z.string(),
      order: z.string(),
      text: z.string(),
    }),
    inputTokens: nullableNumber,
    outputTokens: nullableNumber,
    costUsd: nullableNumber,
    modelMs: z.number(),
    retries: z.number().int(),
    attempts: z.number().int().min(1),
  }),
  z.strictObject({ status: z.literal('error'), message: z.string(), attempts: z.number().int().min(1) }),
  skipped,
]);

const screenResultSchema = z.strictObject({
  id: z.string().min(1),
  sourceHash: z.string().length(64),
  labelHash: z.string().length(64),
  analyze: analyzeResultSchema,
  map: mapResultSchema,
  quality: qualityResultSchema,
  judge: judgeResultSchema,
});

/** One run of the eval: what ran, and the result for each screen. Numbers for the whole run come from {@link summarize}. */
export const resultsSchema = z.strictObject({
  version: z.literal(2),
  date: z.iso.date(),
  provider: z.string().min(1),
  models: z.strictObject({ analyze: z.string().min(1), map: z.string().min(1), judge: z.string().min(1) }),
  prompts: z.record(z.string(), z.strictObject({ version: z.string(), hash: z.string().length(64) })),
  manifestHash: z.string().length(64),
  screens: z.array(screenResultSchema),
});

export type Results = z.infer<typeof resultsSchema>;
export type ScreenResult = z.infer<typeof screenResultSchema>;
export type AnalyzeResult = z.infer<typeof analyzeResultSchema>;
export type MapResult = z.infer<typeof mapResultSchema>;
export type QualityResult = z.infer<typeof qualityResultSchema>;
export type JudgeResult = z.infer<typeof judgeResultSchema>;
