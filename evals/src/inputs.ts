import { createHash } from 'node:crypto';
import { loadPrompt } from '@transpose/ai';
import type { Manifest } from '@transpose/manifest';
import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import type { Label } from './dataset.ts';

/** The prompts that the eval uses: Analyze and Map (with their repair and request prompts), and the visual judge. */
export const EVAL_PROMPTS = [
  'analyze',
  'analyze-request',
  'analyze-repair',
  'map',
  'map-request',
  'map-repair',
  'judge',
  'judge-request',
] as const;

/** The version and the hash of the text of one prompt. */
export interface PromptRecord {
  readonly version: string;
  readonly hash: string;
}

/** The SHA-256 of a text, as lower-case hex. */
export const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

/**
 * The version and the text hash of each prompt. A results file records both, so the gate can tell that a prompt changed,
 * also when its author did not change the version.
 */
export function currentPrompts(): Record<string, PromptRecord> {
  return Object.fromEntries(
    EVAL_PROMPTS.map((name) => {
      const prompt = loadPrompt(name);
      return [name, { version: prompt.version, hash: sha256(prompt.text) }];
    }),
  );
}

/** The manifest of the design system, as the Map prompt gets it. A results file records its hash. */
export const MANIFEST = manifestJson as unknown as Manifest;

/** The hash of the manifest of the design system. */
export function currentManifestHash(): string {
  return sha256(JSON.stringify(MANIFEST));
}

/** The hash of the content of a label, so that a change to a label that the HTML did not cause is noticed. */
export function labelHashOf(label: Label): string {
  return sha256(JSON.stringify(label));
}
