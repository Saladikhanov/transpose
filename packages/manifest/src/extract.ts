import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { withCustomConfig, type ComponentDoc, type PropItem } from 'react-docgen-typescript';
import type { ComponentSpec, Level, PropSpec } from './types.ts';

const LEVELS: Readonly<Record<string, Level>> = {
  atoms: 'atom',
  molecules: 'molecule',
  organisms: 'organism',
  templates: 'template',
};

const NODE_TYPES = new Set([
  'ReactNode',
  'ReactElement',
  'ReactElement<unknown, string | JSXElementConstructor<any>>',
]);

/** Native HTML props that a tree may set. Every other native prop, and every event handler, is left out. */
const NATIVE_PROPS: Readonly<Record<string, 'string' | 'boolean' | 'parse'>> = {
  'aria-label': 'string',
  autoComplete: 'string',
  defaultValue: 'string',
  disabled: 'boolean',
  name: 'string',
  placeholder: 'string',
  required: 'boolean',
  type: 'parse',
};

/** A component folder inside the DS: `src/<levels>/<Name>/<Name>.tsx`. */
export interface ComponentFile {
  readonly name: string;
  readonly level: Level;
  readonly sourcePath: string;
  readonly docsPath: string;
}

/** Lists every component folder in the DS source. */
export function listComponentFiles(dsRoot: string): ComponentFile[] {
  return Object.entries(LEVELS).flatMap(([folder, level]) => {
    const dir = join(dsRoot, 'src', folder);
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({
        name: entry.name,
        level,
        sourcePath: join(dir, entry.name, `${entry.name}.tsx`),
        docsPath: join(dir, entry.name, `${entry.name}.mdx`),
      }));
  });
}

function parseLiteral(raw: string): string | number | undefined {
  const text = raw.trim();
  if (text === 'null' || text === 'undefined') return undefined;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  const quoted = /^"([^"]*)"$/.exec(text) ?? /^'([^']*)'$/.exec(text);
  return quoted?.[1];
}

/** Reads the allowed values of a union of literals, for example `"a" | "b" | null`. Returns undefined for other types. */
export function unionValues(prop: PropItem): (string | number)[] | undefined {
  const raw: unknown = prop.type.value;
  const parts = Array.isArray(raw)
    ? raw.map((item: { value: string }) => item.value)
    : prop.type.name.includes('|')
      ? prop.type.name.split('|')
      : [];
  if (parts.length === 0) return undefined;
  const values = parts.map(parseLiteral);
  const literals = parts.filter((part) => !['null', 'undefined'].includes(part.trim()));
  const parsed = values.filter((value): value is string | number => value !== undefined);
  return parsed.length === literals.length && parsed.length > 0 ? parsed : undefined;
}

/** Docgen types `defaultValue` as `any`; read it as `unknown`. */
function rawDefault(prop: PropItem): unknown {
  const holder: unknown = prop.defaultValue;
  return typeof holder === 'object' && holder !== null && 'value' in holder ? holder.value : undefined;
}

function defaultOf(prop: PropItem): string | number | boolean | undefined {
  const raw = rawDefault(prop);
  if (typeof raw !== 'string') return undefined;
  if (raw === 'true' || raw === 'false') return raw === 'true';
  return /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
}

/** A prop is the DS's own when it is not declared in a dependency, for example `@types/react`. */
function isOwnProp(prop: PropItem): boolean {
  return !(prop.parent?.fileName ?? '').includes('node_modules');
}

/** Turns one docgen prop into a manifest prop. Returns undefined for props that a tree cannot hold. */
export function toPropSpec(prop: PropItem): PropSpec | undefined {
  const native = isOwnProp(prop) ? undefined : NATIVE_PROPS[prop.name];
  if (!isOwnProp(prop) && native === undefined) return undefined;
  const base = { name: prop.name, required: prop.required, description: prop.description };
  if (native === 'string') return { ...base, kind: 'string' };
  if (native === 'boolean') return { ...base, kind: 'boolean' };
  const values = unionValues(prop);
  if (values !== undefined) {
    const raw = rawDefault(prop);
    const spec = { ...base, kind: 'enum' as const, values };
    const fallback = values.find((value) => String(value) === raw);
    return fallback === undefined ? spec : { ...spec, default: fallback };
  }
  if (prop.type.name === 'string') return { ...base, kind: 'string' };
  if (prop.type.name === 'number') return { ...base, kind: 'number' };
  if (prop.type.name === 'boolean') {
    const fallback = defaultOf(prop);
    return typeof fallback === 'boolean'
      ? { ...base, kind: 'boolean', default: fallback }
      : { ...base, kind: 'boolean' };
  }
  return undefined;
}

function cleanDocs(mdx: string): string {
  return mdx
    .split('\n')
    .filter((line) => !/^(import |<Meta|<Canvas|<ArgTypes)/.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Builds the spec of one component from its docgen result and its MDX doc. */
export function toComponentSpec(file: ComponentFile, doc: ComponentDoc): ComponentSpec {
  const all = Object.values(doc.props);
  const children = all.find((prop) => prop.name === 'children' && isOwnProp(prop));
  const slots = all
    .filter((prop) => prop.name !== 'children' && NODE_TYPES.has(prop.type.name) && isOwnProp(prop))
    .map((prop) => prop.name)
    .sort();
  const props = all
    .filter((prop) => prop.name !== 'children' && !slots.includes(prop.name))
    .flatMap((prop) => toPropSpec(prop) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    name: file.name,
    level: file.level,
    description: doc.description,
    acceptsChildren: children !== undefined,
    requiresChildren: children?.required ?? false,
    slots,
    props,
    docs: existsSync(file.docsPath) ? cleanDocs(readFileSync(file.docsPath, 'utf8')) : '',
  };
}

/** Reads every DS component and returns its spec. Throws when a folder has no component of the same name. */
export function extractComponents(dsRoot: string): ComponentSpec[] {
  const parser = withCustomConfig(join(dsRoot, 'tsconfig.json'), {
    shouldExtractLiteralValuesFromEnum: true,
    shouldRemoveUndefinedFromOptional: true,
    skipChildrenPropWithoutDoc: false,
    savePropValueAsString: true,
  });
  const files = listComponentFiles(dsRoot);
  const docs = parser.parse(files.map((file) => file.sourcePath));
  return files.map((file) => {
    const doc = docs.find((item) => item.displayName === file.name && item.filePath === file.sourcePath);
    if (doc === undefined) throw new Error(`${file.sourcePath}: no exported component named ${file.name}.`);
    return toComponentSpec(file, doc);
  });
}
