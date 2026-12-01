import { readFileSync } from 'node:fs';

/** A prompt from `packages/ai/prompts/<name>.md` (rule ai-layer 2). */
export interface Prompt {
  readonly name: string;
  readonly version: string;
  readonly text: string;
}

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;

/** Parses a prompt file: front matter with `name` and `version`, then the prompt text. */
export function parsePrompt(source: string): Prompt {
  const match = FRONT_MATTER.exec(source);
  if (match === null) throw new Error('A prompt file must start with front matter between --- lines.');
  const [, header = '', text = ''] = match;
  const fields = new Map(
    header.split('\n').map((line) => {
      const [key = '', ...rest] = line.split(':');
      return [key.trim(), rest.join(':').trim()] as const;
    }),
  );
  const name = fields.get('name');
  const version = fields.get('version');
  if (name === undefined || name === '' || version === undefined || version === '') {
    throw new Error('A prompt file needs a name and a version in its front matter.');
  }
  return { name, version, text: text.trim() };
}

/** Reads one prompt by name. Throws when the file name and the `name` field differ. */
export function loadPrompt(name: string): Prompt {
  const prompt = parsePrompt(readFileSync(new URL(`../prompts/${name}.md`, import.meta.url), 'utf8'));
  if (prompt.name !== name) throw new Error(`prompts/${name}.md says its name is "${prompt.name}".`);
  return prompt;
}
