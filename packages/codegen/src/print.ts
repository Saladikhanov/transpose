import type { ComponentNode, PropValue, TreeNode } from '@transpose/manifest';

const JSX_SPECIAL = /[{}<>]/;

/** Prints text as a JSX child. Text with `{ } < >` or edge spaces becomes a string expression. */
export function printText(text: string): string {
  return JSX_SPECIAL.test(text) || text.trim() !== text ? `{${JSON.stringify(text)}}` : text;
}

/** Prints one prop. Sorted by the caller, so output does not depend on key order. */
export function printProp(name: string, value: PropValue): string {
  if (value === true) return name;
  if (typeof value === 'string')
    return /["\\\n]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`;
  return `${name}={${String(value)}}`;
}

function printSlot(nodes: readonly TreeNode[]): string {
  const [only] = nodes;
  if (nodes.length === 1 && only !== undefined && typeof only !== 'string') return printNode(only);
  return `<>${nodes.map(printNode).join('')}</>`;
}

/** Prints a node as JSX on one line. Prettier formats the file afterwards. */
export function printNode(node: TreeNode): string {
  if (typeof node === 'string') return printText(node);
  const { component, props = {}, slots = {}, children = [] }: ComponentNode = node;
  const attributes = [
    ...Object.entries(props)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, value]) => printProp(name, value)),
    ...Object.entries(slots)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, nodes]) => `${name}={${printSlot(nodes)}}`),
  ];
  const open = [component, ...attributes].join(' ');
  return children.length === 0
    ? `<${open} />`
    : `<${open}>${children.map(printNode).join('')}</${component}>`;
}

/** Returns every component name in a tree, sorted and without duplicates. */
export function usedComponents(node: TreeNode): string[] {
  const names = new Set<string>();
  const visit = (current: TreeNode): void => {
    if (typeof current === 'string') return;
    names.add(current.component);
    for (const nodes of Object.values(current.slots ?? {})) nodes.forEach(visit);
    (current.children ?? []).forEach(visit);
  };
  visit(node);
  return [...names].sort();
}
