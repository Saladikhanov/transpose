import { AiCallError, type Prompt, type Usage } from '@transpose/ai';

/** Totals over every model call for one screen (first call and repairs). */
export class Totals {
  inputTokens: number | null = 0;
  outputTokens: number | null = 0;
  costUsd: number | null = 0;

  add(usage: Usage, costUsd: number | null): void {
    this.inputTokens =
      this.inputTokens === null || usage.inputTokens === null ? null : this.inputTokens + usage.inputTokens;
    this.outputTokens =
      this.outputTokens === null || usage.outputTokens === null
        ? null
        : this.outputTokens + usage.outputTokens;
    this.costUsd = this.costUsd === null || costUsd === null ? null : this.costUsd + costUsd;
  }
}

/** The previous answer as text for a repair prompt, cut to `maxChars` so the prompt can carry it. */
export function previousAnswer(object: unknown, maxChars: number): string {
  const text = typeof object === 'string' ? object : JSON.stringify(object);
  return text.length > maxChars ? `${text.slice(0, maxChars)} [cut]` : text;
}

/** The trace version of a call that uses several prompt files: `analyze@1,analyze-request@1`. */
export const versionOf = (...prompts: Prompt[]) =>
  prompts.map((prompt) => `${prompt.name}@${prompt.version}`).join(',');

const STEP_NAMES = { analyze: 'Analyze', map: 'Map', edit: 'Edit', links: 'Links' } as const;

/** Says what went wrong in words for the person. Every error shows Retry (plan 004, Behaviour 3). */
export function errorMessage(
  error: unknown,
  screenId: string,
  step: 'analyze' | 'map' | 'edit' | 'links',
): string {
  if (error instanceof AiCallError) {
    if (error.status === 'timeout') return 'The model did not answer in time. Try again.';
    if (error.retryable) return 'The model is busy. Try again in a minute.';
    if (step === 'analyze') return 'The model could not read this screenshot. Try again.';
    if (step === 'map') return 'The model could not build this screen. Try again.';
    return step === 'links'
      ? 'The model could not propose links. Try again.'
      : 'The model could not make this change. Try again.';
  }
  console.error(`${STEP_NAMES[step]} failed for screen ${screenId}.`, error);
  return 'Something went wrong on our side. Try again.';
}
