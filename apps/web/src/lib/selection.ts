import { outlineOf, textOf, valueAtPointer } from '@transpose/manifest';

/** One row of the outline list: a node, named by the chain of components above it. */
export interface OutlineRow {
  readonly pointer: string;
  readonly chain: string;
  readonly text: string | undefined;
}

/** The rows of the outline list for a tree, in reading order. `chain` is for example `Stack › FormField › Input`. */
export function outlineRows(tree: unknown): OutlineRow[] {
  const names: string[] = [];
  return outlineOf(tree).map((item) => {
    names.length = item.depth;
    names.push(item.component);
    return { pointer: item.path, chain: names.join(' › '), text: item.text };
  });
}

/** What the person selected, in words: `Button “Continue”`. Returns `undefined` when the pointer is not a component node of the tree. */
export function describeSelection(tree: unknown, pointer: string): string | undefined {
  const node = valueAtPointer(tree, pointer);
  if (typeof node !== 'object' || node === null || Array.isArray(node) || !('component' in node))
    return undefined;
  const record = node as Record<string, unknown>;
  const component = typeof record['component'] === 'string' ? record['component'] : 'element';
  const text = textOf(record);
  return text === undefined ? component : `${component} “${text}”`;
}
