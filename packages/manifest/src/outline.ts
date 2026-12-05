import { escapeToken } from './patch.ts';

/** One component node in the outline of a tree. */
export interface OutlineItem {
  readonly path: string;
  readonly depth: number;
  readonly component: string;
  readonly text: string | undefined;
}

const MAX_TEXT = 60;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cut = (text: string): string => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);

/** The text that names a node for a person: its first text child, or its `label`, `title` or `name` prop. */
export function textOf(node: Record<string, unknown>): string | undefined {
  const children = Array.isArray(node['children']) ? (node['children'] as unknown[]) : [];
  const first = children.find((item): item is string => typeof item === 'string' && item !== '');
  if (first !== undefined) return cut(first);
  const props = isRecord(node['props']) ? node['props'] : {};
  for (const name of ['label', 'title', 'name']) {
    const value = props[name];
    if (typeof value === 'string' && value !== '') return cut(value);
  }
  return undefined;
}

/**
 * Lists every component node of a tree in reading order, with its JSON Pointer path and depth.
 * The outline is the way to select a node with a keyboard.
 */
export function outlineOf(tree: unknown): OutlineItem[] {
  const items: OutlineItem[] = [];
  const visit = (node: unknown, path: string, depth: number): void => {
    if (!isRecord(node) || typeof node['component'] !== 'string') return;
    items.push({ path, depth, component: node['component'], text: textOf(node) });
    if (Array.isArray(node['children'])) {
      (node['children'] as unknown[]).forEach((item, index) => {
        visit(item, `${path}/children/${String(index)}`, depth + 1);
      });
    }
    const slots = node['slots'];
    if (isRecord(slots)) {
      for (const [name, list] of Object.entries(slots)) {
        if (!Array.isArray(list)) continue;
        (list as unknown[]).forEach((item, index) => {
          visit(item, `${path}/slots/${escapeToken(name)}/${String(index)}`, depth + 1);
        });
      }
    }
  };
  visit(tree, '', 0);
  return items;
}
