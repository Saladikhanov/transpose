import { loadPrompt } from '@transpose/ai';

/** The prompts that the Analyze and Map steps use (including their repair and request prompts). */
export const EVAL_PROMPTS = [
  'analyze',
  'analyze-request',
  'analyze-repair',
  'map',
  'map-request',
  'map-repair',
] as const;

/** The version of each prompt, as in its front matter. A results file records this, so the gate can tell that a prompt changed. */
export function currentPromptVersions(): Record<string, string> {
  return Object.fromEntries(EVAL_PROMPTS.map((name) => [name, loadPrompt(name).version]));
}
