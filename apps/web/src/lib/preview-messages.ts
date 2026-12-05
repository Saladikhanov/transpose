import { z } from 'zod';

/** The frame tells the page that it can receive a tree. */
export const PREVIEW_READY = 'transpose:preview-ready';
/** The page sends a component tree to the frame. */
export const PREVIEW_TREE = 'transpose:preview-tree';

/** The frame tells the page which node the person clicked. The value is a node path of the renderer. */
export const PREVIEW_SELECT = 'transpose:preview-select';

/** The frame tells the page whether it could draw the outline of the selected node. */
export const PREVIEW_OUTLINE = 'transpose:preview-outline';

const outlineMessage = z.object({ type: z.literal(PREVIEW_OUTLINE), visible: z.boolean() });

const treeMessage = z.object({
  type: z.literal(PREVIEW_TREE),
  tree: z.unknown(),
  selectable: z.boolean().optional(),
  selected: z.string().nullable().optional(),
});

const selectMessage = z.object({ type: z.literal(PREVIEW_SELECT), path: z.string().max(500) });

/** Reads a message from the frame about the outline. Returns `undefined` when the message is something else. */
export function parseOutlineMessage(data: unknown): { visible: boolean } | undefined {
  const parsed = outlineMessage.safeParse(data);
  return parsed.success ? { visible: parsed.data.visible } : undefined;
}

/** What the page sends to the frame. */
export interface PreviewState {
  readonly tree: unknown;
  readonly selectable: boolean;
  readonly selected: string | undefined;
}

/** Reads a message from the page. Returns `undefined` when the message is not a tree message. */
export function parseTreeMessage(data: unknown): PreviewState | undefined {
  const parsed = treeMessage.safeParse(data);
  if (!parsed.success) return undefined;
  return {
    tree: parsed.data.tree,
    selectable: parsed.data.selectable ?? false,
    selected: parsed.data.selected ?? undefined,
  };
}

/** Reads a message from the frame. Returns the node path that was clicked, or `undefined` when the message is something else. */
export function parseSelectMessage(data: unknown): { path: string } | undefined {
  const parsed = selectMessage.safeParse(data);
  return parsed.success ? { path: parsed.data.path } : undefined;
}

/** True when a message is the ready message of the frame. */
export function isReadyMessage(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'type' in data && data.type === PREVIEW_READY;
}

/** The viewport width of the frame for each button, in pixels. The frame is scaled down when the column is narrower. */
export const PREVIEW_WIDTHS = { phone: 390, tablet: 768, desktop: 1280 } as const;
export type PreviewWidth = keyof typeof PREVIEW_WIDTHS;

/** The viewport height of the frame, in pixels. */
export const PREVIEW_HEIGHT = 700;

/** How much to scale a frame of `width` pixels to fit a column of `available` pixels. Never above 1. */
export function scaleToFit(width: number, available: number): number {
  return available <= 0 ? 1 : Math.min(1, available / width);
}
