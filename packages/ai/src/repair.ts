import type { z } from 'zod';

/** The result of {@link validateWithRepair}. `fallback` is true when every repair failed. */
export type RepairResult<T> =
  | { readonly ok: true; readonly value: T; readonly repairs: number }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
      readonly repairs: number;
      readonly fallback: true;
    };

/** Turns zod issues into short lines with paths, for the person and for the model. */
export function issuesToLines(error: z.ZodError): string[] {
  return error.issues.map(
    (issue) => `${issue.path.length === 0 ? 'root' : issue.path.join('.')}: ${issue.message}`,
  );
}

/**
 * Validates model output. On failure it asks for a repair with the errors, at most `maxRepairs` times (rule ai-layer 3).
 * `repair` receives the error lines and the attempt number (1, 2) and returns the new output.
 */
export async function validateWithRepair<T>(
  first: unknown,
  schema: z.ZodType<T>,
  repair: (errors: readonly string[], attempt: number) => Promise<unknown>,
  maxRepairs = 2,
): Promise<RepairResult<T>> {
  let candidate = first;
  for (let attempt = 0; ; attempt += 1) {
    const result = schema.safeParse(candidate);
    if (result.success) return { ok: true, value: result.data, repairs: attempt };
    const errors = issuesToLines(result.error);
    if (attempt === maxRepairs) return { ok: false, errors, repairs: attempt, fallback: true };
    candidate = await repair(errors, attempt + 1);
  }
}
