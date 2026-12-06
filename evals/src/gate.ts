import { needsRun } from './steps.ts';
import type { PromptRecord } from './inputs.ts';
import type { Results } from './results.ts';
import { summarize } from './results.ts';
import type { Thresholds } from './thresholds.ts';

/** What the gate compares a results file with. */
export interface GateInput {
  readonly results: Results;
  readonly thresholds: Thresholds;
  /** The prompts as they are now. */
  readonly prompts: Readonly<Record<string, PromptRecord>>;
  /** The hash of the manifest as it is now. */
  readonly manifestHash: string;
  /** The screens of the dataset as they are now. */
  readonly dataset: readonly {
    readonly id: string;
    readonly sourceHash: string;
    readonly labelHash: string;
  }[];
}

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`;

/**
 * Checks a committed results file (decision `evals-gate-reads-committed-results`).
 * Returns one sentence for each problem, and an empty list when the file passes.
 * It does not check the model: a run may use any model, and the file and the report say which one.
 */
export function checkResults(input: GateInput): string[] {
  const { results, thresholds } = input;
  const problems: string[] = [];

  const resultById = new Map(results.screens.map((screen) => [screen.id, screen]));
  for (const screen of input.dataset) {
    const result = resultById.get(screen.id);
    if (result === undefined) problems.push(`The results have no screen "${screen.id}".`);
    else if (result.sourceHash !== screen.sourceHash || result.labelHash !== screen.labelHash) {
      problems.push(`The screen "${screen.id}" changed after the run. Run the eval again.`);
    }
  }
  for (const id of resultById.keys()) {
    if (!input.dataset.some((screen) => screen.id === id)) {
      problems.push(`The results have a screen "${id}" that is not in the dataset.`);
    }
  }

  const names = new Set([...Object.keys(input.prompts), ...Object.keys(results.prompts)]);
  for (const name of [...names].sort()) {
    const now = input.prompts[name];
    const then = results.prompts[name];
    if (now?.version !== then?.version) {
      problems.push(
        `The prompt "${name}" is version ${now?.version ?? 'missing'} now, and the run used ${then?.version ?? 'missing'}. Run the eval again.`,
      );
    } else if (now?.hash !== then?.hash) {
      problems.push(
        `The text of the prompt "${name}" changed, and its version did not. Change the version, and run the eval again.`,
      );
    }
  }
  if (input.manifestHash !== results.manifestHash) {
    problems.push('The manifest of the design system changed after the run. Run the eval again.');
  }

  for (const result of results.screens) {
    if (result.map.status === 'ok') {
      for (const step of ['quality', 'judge'] as const) {
        if (needsRun(result[step])) {
          problems.push(
            `The screen "${result.id}" has no ${step} result, or it ended because the model was busy. Run the eval again.`,
          );
        }
      }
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
