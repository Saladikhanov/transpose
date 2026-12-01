import type { Usage } from './provider.ts';

/** USD per one million tokens. */
interface Price {
  readonly input: number;
  readonly output: number;
}

/**
 * List prices from the Anthropic pricing table, checked on {@link PRICES_CHECKED_ON}.
 * A model that is not here has no known price: its cost is recorded as null, never guessed.
 */
const PRICES: Readonly<Record<string, Price>> = {
  'anthropic/claude-opus-5-5': { input: 4, output: 20 },
  'anthropic/claude-sonnet-5-5': { input: 2, output: 10 },
  'anthropic/claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

/** Date the prices above were checked. */
export const PRICES_CHECKED_ON = '2026-12-01';

/** Returns the cost in USD, or null when the price or a token count is unknown. */
export function costOf(provider: string, model: string, usage: Usage): number | null {
  const price = PRICES[`${provider}/${model}`];
  if (price === undefined || usage.inputTokens === null || usage.outputTokens === null) return null;
  return (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1_000_000;
}
