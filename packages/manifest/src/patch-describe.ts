import { textOf } from './outline.ts';
import { applyPatch, parsePointer, valueAtPointer, type Patch, type PatchOperation } from './patch.ts';

/** One change of a patch in plain words, with the value before and after it. */
export interface PatchLine {
  readonly operation: PatchOperation['op'];
  readonly path: string;
  readonly before: string | undefined;
  readonly after: string | undefined;
  readonly text: string;
}

const MAX_VALUE = 60;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A value as short text: a string in quotes, a node as its component and text, a list as its length. */
function summarize(value: unknown): string {
  if (typeof value === 'string') {
    return JSON.stringify(value.length > MAX_VALUE ? `${value.slice(0, MAX_VALUE)}…` : value);
  }
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `a list of ${String(value.length)}`;
  if (isRecord(value) && typeof value['component'] === 'string') {
    const text = textOf(value);
    return text === undefined ? value['component'] : `${value['component']} ${JSON.stringify(text)}`;
  }
  return 'an object';
}

/**
 * Names the place that a path points to, for example `FormField › Input › props.type`.
 * It uses the names of the last two components on the way, and the keys after the last one.
 */
function labelOf(tree: unknown, tokens: readonly string[]): string {
  const names: string[] = [];
  let tail: string[] = [];
  let current: unknown = tree;
  if (isRecord(tree) && typeof tree['component'] === 'string') names.push(tree['component']);
  for (const token of tokens) {
    if (Array.isArray(current)) {
      current = current[Number(token)] as unknown;
      tail = [];
      if (isRecord(current) && typeof current['component'] === 'string') names.push(current['component']);
    } else if (isRecord(current)) {
      current = current[token];
      if (token !== 'children' && token !== 'slots') tail.push(token);
    } else {
      break;
    }
  }
  const place = names.slice(-2).join(' › ');
  const keys = tail.join('.');
  return keys === '' ? place : `${place} › ${keys}`;
}

/**
 * Describes each operation of a patch in plain words, in order, against the tree as it is before the patch.
 * Each operation is applied to a copy, so later lines see the effect of earlier ones.
 * Returns `undefined` when the patch cannot be applied.
 */
export function describePatch(tree: unknown, patch: Patch): PatchLine[] | undefined {
  const lines: PatchLine[] = [];
  let current = tree;
  for (const operation of patch) {
    const tokens = parsePointer(operation.path);
    const applied = applyPatch(current, [operation]);
    if (tokens === undefined || !applied.ok) return undefined;
    const key = tokens.at(-1);
    const parentValue = valueAtPointer(current, operation.path.slice(0, operation.path.lastIndexOf('/')));
    const inList = Array.isArray(parentValue);
    const existing = valueAtPointer(current, operation.path);
    const overwrite = operation.op === 'add' && !inList && existing !== undefined;
    const before = operation.op !== 'add' || overwrite ? summarize(existing) : undefined;
    const after = operation.op === 'remove' ? undefined : summarize(operation.value);
    const place = labelOf(current, tokens);
    const parent = labelOf(current, tokens.slice(0, -1));
    const spot =
      !Array.isArray(parentValue) || key === undefined || key === '-' || Number(key) >= parentValue.length
        ? 'at the end'
        : `at position ${String(Number(key) + 1)}`;
    let text: string;
    if (operation.op === 'replace' || overwrite) text = `Change ${place}: ${before ?? ''} → ${after ?? ''}`;
    else if (operation.op === 'add') {
      text = inList ? `Add ${after ?? ''} to ${parent}, ${spot}` : `Set ${place}: ${after ?? ''}`;
    } else text = inList ? `Remove ${before ?? ''} from ${parent}` : `Remove ${place} (${before ?? ''})`;
    lines.push({ operation: operation.op, path: operation.path, before, after, text });
    current = applied.tree;
  }
  return lines;
}
