import { escapeToken, parsePointer } from './patch.ts';

/**
 * Turns a node path of the renderer and of `validateTree` errors (`children[1].slots.actions[0]`) into a JSON Pointer
 * (`/children/1/slots/actions/0`). The root is `''` in both. Returns `undefined` for a path in another format.
 */
export function nodePathToPointer(path: string): string | undefined {
  if (path === '' || path === 'root') return '';
  if (!/^[A-Za-z_][\w-]*(\[\d+\])*(\.[A-Za-z_][\w-]*(\[\d+\])*)*$/.test(path)) return undefined;
  const tokens = [...path.matchAll(/([A-Za-z_][\w-]*)|\[(\d+)\]/g)].map(
    (match) => match[1] ?? match[2] ?? '',
  );
  return `/${tokens.map(escapeToken).join('/')}`;
}

/** Turns a JSON Pointer of a node into a node path of the renderer. The reverse of {@link nodePathToPointer}. */
export function pointerToNodePath(pointer: string): string | undefined {
  if (pointer === '') return '';
  const tokens = parsePointer(pointer);
  if (tokens === undefined) return undefined;
  let path = '';
  for (const token of tokens) {
    if (/^\d+$/.test(token)) path += `[${token}]`;
    else if (/^[A-Za-z_][\w-]*$/.test(token)) path += path === '' ? token : `.${token}`;
    else return undefined;
  }
  return path;
}
