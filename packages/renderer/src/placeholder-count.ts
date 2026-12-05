import { validateTree, type Manifest } from '@transpose/manifest';
import builtManifest from '@transpose/manifest/manifest.json' with { type: 'json' };
import { errorsByNode } from './node-path.ts';

const isInside = (path: string, parent: string): boolean =>
  parent === '' ? path !== '' : path.startsWith(`${parent}.`) || path.startsWith(`${parent}[`);

/**
 * Counts the placeholders that `TreeRenderer` shows for a tree: one for each node with an error that is not inside
 * another node with an error. A node with two wrong props counts once.
 */
export function countPlaceholders(tree: unknown, manifest: Manifest = builtManifest as Manifest): number {
  const result = validateTree(tree, manifest);
  if (result.ok) return 0;
  const paths = [...errorsByNode(result.errors).keys()];
  return paths.filter((path) => !paths.some((other) => other !== path && isInside(path, other))).length;
}
