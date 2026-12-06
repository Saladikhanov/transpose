import type { Results } from './results.ts';
import { summarize } from './results.ts';
import type { Thresholds } from './thresholds.ts';

/** What the gate compares a results file with. */
export interface GateInput {
  readonly results: Results;
  readonly thresholds: Thresholds;
  /** The versions of the prompts as they are now. */
  readonly promptVersions: Readonly<Record<string, string>>;
  /** The screens of the dataset as they are now. */
  readonly dataset: readonly { readonly id: string; readonly sourceHash: string }[];
}

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

/**
 * Checks a committed results file (decision `evals-gate-reads-committed-results`).
 * Returns one sentence for each problem, and an empty list when the file passes.
 */
export function checkResults(input: GateInput): string[] {
  const { results, thresholds } = input;
  const problems: string[] = [];

  const resultById = new Map(results.screens.map((screen) => [screen.id, screen]));
  for (const screen of input.dataset) {
    const result = resultById.get(screen.id);
    if (result === undefined) problems.push(`The results have no screen "${screen.id}".`);
    else if (result.sourceHash !== screen.sourceHash) {
      problems.push(`The screen "${screen.id}" changed after the run. Run the eval again.`);
    }
  }
  for (const id of resultById.keys()) {
    if (!input.dataset.some((screen) => screen.id === id))
      problems.push(`The results have a screen "${id}" that is not in the dataset.`);
  }

  const names = new Set([...Object.keys(input.promptVersions), ...Object.keys(results.promptVersions)]);
  for (const name of [...names].sort()) {
    const now = input.promptVersions[name];
    const then = results.promptVersions[name];
    if (now !== then) {
      problems.push(
        `The prompt "${name}" is version ${now ?? 'missing'} now, and the run used ${then ?? 'missing'}. Run the eval again.`,
      );
    }
  }

  const summary = summarize(results);
  const checks = [
    ['Analyze recall', summary.analyzeRecall, thresholds.floor.analyzeRecall],
    ['Analyze precision', summary.analyzePrecision, thresholds.floor.analyzePrecision],
    ['Map validity', summary.mapValidity, thresholds.floor.mapValidity],
  ] as const;
  for (const [name, value, floor] of checks) {
    if (value < floor) problems.push(`${name} is ${percent(value)}. The floor is ${percent(floor)}.`);
  }
  return problems;
}
