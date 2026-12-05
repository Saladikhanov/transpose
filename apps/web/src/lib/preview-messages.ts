import { z } from 'zod';

/** The frame tells the page that it can receive a tree. */
export const PREVIEW_READY = 'transpose:preview-ready';
/** The page sends a component tree to the frame. */
export const PREVIEW_TREE = 'transpose:preview-tree';

const treeMessage = z.object({ type: z.literal(PREVIEW_TREE), tree: z.unknown() });

/** Reads a message from the page. Returns `undefined` when the message is not a tree message. */
export function parseTreeMessage(data: unknown): { tree: unknown } | undefined {
  const parsed = treeMessage.safeParse(data);
  return parsed.success ? { tree: parsed.data.tree } : undefined;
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
