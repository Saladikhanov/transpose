import { validateTree, type Manifest, type TreeError } from '@transpose/manifest';

/** What the runner knows about one Map run. `repairs` and `fallback` come from the `ai_calls` row. */
export interface MapScoreInput {
  readonly tree: unknown;
  readonly manifest: Manifest;
  readonly repairs: number;
  readonly fallback: boolean;
}

/** The result of checking one component tree. */
export interface MapScore {
  /** The tree passes `validateTree` and Map did not fall back to placeholders. */
  readonly valid: boolean;
  /** The number of errors that `validateTree` finds. These are the rule violations of the screen. */
  readonly errorCount: number;
  readonly errors: readonly TreeError[];
  readonly repairs: number;
  readonly fallback: boolean;
}

/** Checks a component tree against the manifest (plan 007, Map row of spec section 9). */
export function scoreMap(input: MapScoreInput): MapScore {
  const result = validateTree(input.tree, input.manifest);
  const errors = result.ok ? [] : result.errors;
  return {
    valid: result.ok && !input.fallback,
    errorCount: errors.length,
    errors,
    repairs: input.repairs,
    fallback: input.fallback,
  };
}
