import { outlineOf, textOf, valueAtPointer } from '@transpose/manifest';

/** One row of the outline list: a node, and the components above it, nearest first. */
export interface OutlineRow {
  readonly pointer: string;
  readonly name: string;
  readonly ancestors: string;
}

/**
 * The rows of the outline list for a tree, in reading order. `name` is the component and its text, for example
 * `FormField “Email”`. `ancestors` is the chain above it, nearest first, for example `Stack, Centered`; the root has none.
 */
export function outlineRows(tree: unknown): OutlineRow[] {
  const names: string[] = [];
  return outlineOf(tree).map((item) => {
    const above = names.slice(0, item.depth).reverse().join(', ');
    names.length = item.depth;
    names.push(item.component);
    const name = item.text === undefined ? item.component : `${item.component} “${item.text}”`;
    return { pointer: item.path, name, ancestors: above };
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
