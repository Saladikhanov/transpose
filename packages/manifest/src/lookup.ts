import type { ComponentSpec, Level, Manifest } from './types.ts';

/** One hit of {@link searchComponents}: enough to choose a component. Use {@link getComponent} for the details. */
export interface ComponentHit {
  readonly name: string;
  readonly level: Level;
  readonly description: string;
}

const MAX_HITS = 5;
const MIN_WORD_LENGTH = 3;
const NAME_MATCH = 5;
const DESCRIPTION_MATCH = 3;
const DOCS_MATCH = 1;

function wordsOf(text: string): string[] {
  const separated = text.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return separated
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= MIN_WORD_LENGTH);
}

function score(spec: ComponentSpec, queryWords: readonly string[]): number {
  const nameWords = new Set(wordsOf(spec.name));
  const descriptionWords = new Set(wordsOf(spec.description));
  const docsWords = new Set(wordsOf(spec.docs));
  let total = 0;
  for (const word of queryWords) {
    if (nameWords.has(word)) total += NAME_MATCH;
    if (descriptionWords.has(word)) total += DESCRIPTION_MATCH;
    if (docsWords.has(word)) total += DOCS_MATCH;
  }
  return total;
}

/**
 * Finds the components that match the words of a query, best first, at most 5.
 * A word counts when it is in the name, the description or the docs. A name counts most.
 * Words shorter than 3 letters are ignored. Embedding search replaces this in week 5.
 */
export function searchComponents(manifest: Manifest, query: string): ComponentHit[] {
  const queryWords = wordsOf(query);
  return manifest.components
    .map((spec) => ({ spec, points: score(spec, queryWords) }))
    .filter((item) => item.points > 0)
    .sort((a, b) => b.points - a.points || a.spec.name.localeCompare(b.spec.name))
    .slice(0, MAX_HITS)
    .map(({ spec }) => ({ name: spec.name, level: spec.level, description: spec.description }));
}

/** The result of {@link getComponent}: the entry, or a text that says what to do next. */
export type ComponentLookup =
  | { readonly found: true; readonly component: ComponentSpec }
  | { readonly found: false; readonly message: string };

/** Returns the full manifest entry of one component. For an unknown name, the message lists the real names. */
export function getComponent(manifest: Manifest, name: string): ComponentLookup {
  const component = manifest.components.find((spec) => spec.name === name);
  if (component !== undefined) return { found: true, component };
  const names = manifest.components.map((spec) => spec.name).join(', ');
  return { found: false, message: `There is no component named "${name}". The components are: ${names}.` };
}

/** One line per component, for the system prompt: `Panel (organism): A self-contained section block.` */
export function componentIndex(manifest: Manifest): string {
  return manifest.components
    .map((spec) => `- ${spec.name} (${spec.level}): ${spec.description.split('\n')[0] ?? ''}`)
    .join('\n');
}
