import type { PromptRecord } from './inputs.ts';
import type { Results, ScreenResult } from './results.ts';

/** What an earlier run must have in common with this run, so that its screens can be kept. */
export interface RunInputs {
  readonly provider: string;
  readonly models: { readonly analyze: string; readonly map: string; readonly judge: string };
  readonly prompts: Readonly<Record<string, PromptRecord>>;
  readonly manifestHash: string;
}

/** The screens of an earlier run that this run may keep: all of them when the provider, the models, the prompts and the manifest are the same, and none when not. */
export function reusableScreens(earlier: Results | undefined, now: RunInputs): ScreenResult[] {
  if (earlier === undefined) return [];
  const same =
    earlier.provider === now.provider &&
    earlier.models.analyze === now.models.analyze &&
    earlier.models.map === now.models.map &&
    earlier.models.judge === now.models.judge &&
    earlier.manifestHash === now.manifestHash &&
    JSON.stringify(earlier.prompts) === JSON.stringify(now.prompts);
  return same ? earlier.screens : [];
}

/** The options of the command line: `--only a,b` runs some screens, `--fresh` ignores the results of an earlier run. */
export function readOptions(argv: readonly string[]): {
  only: readonly string[] | undefined;
  fresh: boolean;
} {
  const only = argv.indexOf('--only');
  const list = only === -1 ? undefined : argv[only + 1];
  if (only !== -1 && (list === undefined || list.startsWith('--'))) {
    throw new Error('Give the screen ids after --only, for example: --only login,checkout-mobile');
  }
  return { only: list?.split(','), fresh: argv.includes('--fresh') };
}
