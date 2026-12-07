import { z } from 'zod';
import { outlineOf, type OutlineItem } from './outline.ts';
import { valueAtPointer } from './patch.ts';

/** The components that a person clicks to go on. Only `Button` acts in the DS today. */
const CLICKABLE_COMPONENTS: readonly string[] = ['Button'];

/** A control of a screen that a link can start from. */
export type ClickableNode = Pick<OutlineItem, 'path' | 'component' | 'text'>;

/** A link as the web app and the API hold it: the control (a JSON Pointer) and the screen it leads to. */
export const flowLinkSchema = z.strictObject({
  fromScreenId: z.uuid(),
  pointer: z.string().startsWith('/').max(500),
  toScreenId: z.uuid(),
});

export type FlowLink = z.infer<typeof flowLinkSchema>;

/** Lists the controls of a tree that a link can start from, in reading order. */
export function clickableNodes(tree: unknown): ClickableNode[] {
  return outlineOf(tree)
    .filter((item) => CLICKABLE_COMPONENTS.includes(item.component))
    .map(({ path, component, text }) => ({ path, component, text }));
}

/**
 * True when the pointer of a link still points at a control of the tree.
 * A chat edit can move or remove the control, so the check runs against the tree that is on show.
 */
export function linkIsValid(tree: unknown, link: Pick<FlowLink, 'pointer'>): boolean {
  const node = valueAtPointer(tree, link.pointer);
  return (
    typeof node === 'object' &&
    node !== null &&
    'component' in node &&
    typeof node.component === 'string' &&
    CLICKABLE_COMPONENTS.includes(node.component)
  );
}
