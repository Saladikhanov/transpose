import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const levelsSchema = z.strictObject({
  analyzeRecall: z.number().min(0).max(1),
  analyzePrecision: z.number().min(0).max(1),
  mapValidity: z.number().min(0).max(1),
});

/**
 * `target` is the goal of the spec. `floor` is what CI checks. The floor starts at the target and is lowered, with a reason in `note`,
 * only when the first run of a provider is below the target. It stops a fall; it is not the goal.
 */
export const thresholdsSchema = z.strictObject({
  note: z.string(),
  target: levelsSchema,
  floor: levelsSchema,
});

export type Thresholds = z.infer<typeof thresholdsSchema>;

/** Reads `evals/thresholds.json`. */
export function readThresholds(
  path: string = fileURLToPath(new URL('../thresholds.json', import.meta.url)),
): Thresholds {
  return thresholdsSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}
