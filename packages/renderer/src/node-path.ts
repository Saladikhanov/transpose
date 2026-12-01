import type { TreeError } from '@transpose/manifest';

/**
 * Returns the path of the node that an error belongs to.
 * Node paths end with `]` or are the root (`''`): `children[1].props.tone` → `children[1]`, `props.level` → `''`.
 */
export function nodePathOf(errorPath: string): string {
  if (errorPath === 'root') return '';
  if (errorPath.endsWith(']')) return errorPath;
  return errorPath.slice(0, errorPath.lastIndexOf(']') + 1);
}

/** Groups tree errors by the node they belong to. */
export function errorsByNode(errors: readonly TreeError[]): ReadonlyMap<string, readonly string[]> {
  const map = new Map<string, string[]>();
  for (const error of errors) {
    const key = nodePathOf(error.path);
    map.set(key, [...(map.get(key) ?? []), error.message]);
  }
  return map;
}
