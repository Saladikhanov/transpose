import type { StreamEvent } from '@transpose/events';

/** What one Analyze or Map step did, read from its events. */
export interface StepOutcome {
  /** The tree from `screen.done` (Analyze) or `map.done` (Map). Undefined when the step ended with no tree. */
  readonly tree: unknown;
  /** True when Map ended with placeholders. Always false for Analyze. */
  readonly fallback: boolean;
  readonly repairs: number;
  readonly retries: number;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd: number | null;
  /** The sum of the model time of every call of the step, including repairs. */
  readonly modelMs: number;
  /** The message of the error event, or a note that the stream ended with no result. Undefined when there is a tree. */
  readonly error: string | undefined;
}

const sumOrNull = (values: readonly (number | null)[]): number | null => {
  const known = values.filter((value): value is number => value !== null);
  return known.length === 0 ? null : known.reduce((total, value) => total + value, 0);
};

/** Reads the events of one step. A usage event is one model call, so usage is summed. */
export function foldEvents(events: readonly StreamEvent[], step: 'analyze' | 'map'): StepOutcome {
  let tree: unknown;
  let fallback = false;
  let error: string | undefined;
  const usage = events.filter((event) => event.type === 'usage');
  for (const event of events) {
    if (step === 'analyze' && event.type === 'screen.done') tree = event.tree;
    if (step === 'map' && event.type === 'map.done') {
      tree = event.tree;
      fallback = event.fallback;
    }
    if (event.type === 'error') error = event.message;
  }
  return {
    tree,
    fallback,
    repairs: events.filter((event) => event.type === 'repair.attempt').length,
    retries: events.filter((event) => event.type === 'retry').length,
    inputTokens: sumOrNull(usage.map((event) => event.inputTokens)),
    outputTokens: sumOrNull(usage.map((event) => event.outputTokens)),
    costUsd: sumOrNull(usage.map((event) => event.costUsd)),
    modelMs: usage.reduce((total, event) => total + event.latencyMs, 0),
    error: tree !== undefined ? undefined : (error ?? 'The stream ended with no result.'),
  };
}
