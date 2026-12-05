import { validateTree, type Manifest } from '@transpose/manifest';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The last item of a list is still being written. Keep all items before it. Drop the last item when it is a text (it
 * may be cut). For a node, keep what is complete inside it, and keep the node only when it is valid alone.
 */
function pruneOpenList(items: unknown, manifest: Manifest): unknown[] {
  if (!Array.isArray(items)) return [];
  const closed = items.slice(0, -1) as unknown[];
  const open = pruneOpenNode(items.at(-1), manifest);
  return open === undefined || !validateTree(open, manifest).ok ? closed : [...closed, open];
}

/** In `slots`, every list except the last one is complete. The last one is open. */
function pruneOpenSlots(slots: unknown, manifest: Manifest): Record<string, unknown> {
  if (!isPlainObject(slots)) return {};
  const names = Object.keys(slots);
  const result: Record<string, unknown> = {};
  names.forEach((name, index) => {
    result[name] = index === names.length - 1 ? pruneOpenList(slots[name], manifest) : slots[name];
  });
  return result;
}

/**
 * Cuts an open node down to what is complete. The model writes keys in order, so the last key is the one being written:
 * an open `props` is dropped, and an open `children` or `slots` is cut again inside. A node with no `children` and no
 * `slots` yet is a leaf that may be cut, so it is dropped.
 */
function pruneOpenNode(node: unknown, manifest: Manifest): Record<string, unknown> | undefined {
  if (!isPlainObject(node) || typeof node['component'] !== 'string') return undefined;
  const keys = Object.keys(node);
  const lastKey = keys.at(-1);
  const result: Record<string, unknown> = {};
  for (const key of keys) {
    const isOpen = key === lastKey;
    if (key === 'children') result[key] = isOpen ? pruneOpenList(node[key], manifest) : node[key];
    else if (key === 'slots') result[key] = isOpen ? pruneOpenSlots(node[key], manifest) : node[key];
    else if (key !== 'props' || !isOpen) result[key] = node[key];
  }
  return 'children' in result || 'slots' in result ? result : undefined;
}

/**
 * Turns the partial tree that the model has written so far into a tree that has only complete parts, or `undefined`.
 * Every list loses its last item while that item is being written, unless the item is valid alone. Parts inside that item stay when they are complete.
 */
export function pruneToComplete(partial: unknown, manifest: Manifest): Record<string, unknown> | undefined {
  return pruneOpenNode(partial, manifest);
}

/**
 * Chooses the partial trees that the API sends to the person during Map (decision `map-streams-valid-partial-trees`).
 * A tree is sent only when it passes `validateTree`, differs from the last one sent, and comes at least `minGapMs` after it.
 */
export class PartialTrees {
  private readonly manifest: Manifest;
  private readonly now: () => number;
  private readonly minGapMs: number;
  private lastSent = '';
  private sentAt = Number.NEGATIVE_INFINITY;

  constructor(manifest: Manifest, now: () => number = () => performance.now(), minGapMs = 150) {
    this.manifest = manifest;
    this.now = now;
    this.minGapMs = minGapMs;
  }

  /** Returns the tree to send for this partial value, or `undefined` when there is nothing new and valid to send. */
  next(partial: unknown): unknown {
    const pruned = pruneToComplete(partial, this.manifest);
    if (pruned === undefined || !validateTree(pruned, this.manifest).ok) return undefined;
    const text = JSON.stringify(pruned);
    const time = this.now();
    if (text === this.lastSent || time - this.sentAt < this.minGapMs) return undefined;
    this.lastSent = text;
    this.sentAt = time;
    return pruned;
  }
}
