/** What {@link analyzeInOrder} needs from its caller. */
export interface AnalyzeRun {
  readonly count: number;
  /** Analyzes one screen. It must not throw: a failure is the state of that screen. */
  readonly analyze: (index: number) => Promise<void>;
  /** True for a screen that the person stopped while it was waiting. */
  readonly skip: (index: number) => boolean;
  /** False after Start over, so the run stops. */
  readonly isCurrent: () => boolean;
}

/**
 * Analyzes the screens one after another, in the order of the flow (one request at a time, because of the model request limit).
 * A screen that failed or was stopped does not stop the next one.
 */
export async function analyzeInOrder(run: AnalyzeRun): Promise<void> {
  for (let index = 0; index < run.count; index += 1) {
    if (!run.isCurrent()) return;
    if (run.skip(index)) continue;
    await run.analyze(index);
  }
}
