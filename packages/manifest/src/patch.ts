import { z } from 'zod';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const INDEX = /^(0|[1-9]\d*)$/;

const path = z.string().regex(/^\//, 'A path must start with "/".');

/** One change in a patch. This is a small part of JSON Patch (RFC 6902): no `move`, `copy` or `test` (decision `json-patch-subset`). */
export const patchOperationSchema = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('add'), path, value: z.json() }),
  z.strictObject({ op: z.literal('replace'), path, value: z.json() }),
  z.strictObject({ op: z.literal('remove'), path }),
]);

/** The most operations that one patch can have. A patch for one element is short. */
export const MAX_PATCH_OPERATIONS = 20;

/** A patch: a list of changes, applied in order. */
export const patchSchema = z.array(patchOperationSchema).min(1).max(MAX_PATCH_OPERATIONS);

/** One change in a patch. */
export type PatchOperation = z.infer<typeof patchOperationSchema>;
/** A list of changes. */
export type Patch = readonly PatchOperation[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Escapes one key for a JSON Pointer: `~` becomes `~0` and `/` becomes `~1`. */
export const escapeToken = (token: string): string => token.replace(/~/g, '~0').replace(/\//g, '~1');

/** Splits a JSON Pointer into keys. Returns `undefined` for a pointer that is not valid. */
export function parsePointer(pointer: string): string[] | undefined {
  if (!pointer.startsWith('/') || /~(?![01])/.test(pointer)) return undefined;
  return pointer
    .slice(1)
    .split('/')
    .map((token) => token.replace(/~1/g, '/').replace(/~0/g, '~'));
}

function child(container: unknown, token: string): { found: boolean; value: unknown } {
  if (Array.isArray(container)) {
    const found = INDEX.test(token) && Number(token) < container.length;
    return { found, value: found ? (container[Number(token)] as unknown) : undefined };
  }
  if (isRecord(container) && Object.hasOwn(container, token)) return { found: true, value: container[token] };
  return { found: false, value: undefined };
}

/** Reads the value at a JSON Pointer in a tree, or `undefined` when there is none. The empty pointer is the whole tree. */
export function valueAtPointer(tree: unknown, pointer: string): unknown {
  if (pointer === '') return tree;
  const tokens = parsePointer(pointer);
  if (tokens === undefined) return undefined;
  let current: unknown = tree;
  for (const token of tokens) {
    const next = child(current, token);
    if (!next.found) return undefined;
    current = next.value;
  }
  return current;
}

/** The result of {@link applyPatch}: the new tree, or the first problem with the number of the operation. */
export type PatchResult =
  { readonly ok: true; readonly tree: unknown } | { readonly ok: false; readonly error: string };

/**
 * Applies a patch to a copy of a tree and returns the copy. The input is never changed.
 * It stops at the first operation that cannot be applied. It does not check the new tree: use `validateTree` for that.
 */
export function applyPatch(tree: unknown, patch: Patch): PatchResult {
  const copy = structuredClone(tree);
  for (const [index, operation] of patch.entries()) {
    const fail = (reason: string): PatchResult => ({
      ok: false,
      error: `Operation ${String(index + 1)} (${operation.op} ${operation.path}): ${reason}`,
    });
    const tokens = parsePointer(operation.path);
    if (tokens === undefined) return fail('The path is not a valid JSON Pointer.');
    if (tokens.some((token) => FORBIDDEN_KEYS.has(token))) return fail('This key is not allowed.');
    const key = tokens.at(-1) ?? '';
    let parent: unknown = copy;
    for (const token of tokens.slice(0, -1)) {
      const next = child(parent, token);
      if (!next.found) return fail('The path does not exist.');
      parent = next.value;
    }
    const value = operation.op === 'remove' ? undefined : structuredClone(operation.value);

    if (Array.isArray(parent)) {
      if (operation.op === 'add' && key === '-') parent.push(value);
      else if (!INDEX.test(key)) return fail('The index is not a number.');
      else if (operation.op === 'add' && Number(key) <= parent.length) parent.splice(Number(key), 0, value);
      else if (operation.op === 'add' || Number(key) >= parent.length)
        return fail('The index is out of range.');
      else if (operation.op === 'replace') parent[Number(key)] = value;
      else parent.splice(Number(key), 1);
    } else if (isRecord(parent)) {
      if (operation.op === 'add') parent[key] = value;
      else if (!Object.hasOwn(parent, key)) return fail('There is no value at this path.');
      else if (operation.op === 'replace') parent[key] = value;
      else Reflect.deleteProperty(parent, key);
    } else {
      return fail('The path goes through a value that has no children.');
    }
  }
  return { ok: true, tree: copy };
}

/**
 * Checks that a patch stays inside the element that the person selected (decision `edit-patches-stay-in-the-selected-node`).
 * Every path must be the selected element or inside it. One exception: an `add` may put a new element next to the
 * selected one, in the same list, so "add a phone field under this one" works. Returns one line for each problem.
 */
export function patchScopeErrors(patch: Patch, selected: string): string[] {
  const list = selected === '' ? undefined : selected.slice(0, selected.lastIndexOf('/'));
  const errors: string[] = [];
  for (const [index, operation] of patch.entries()) {
    const inside =
      selected === '' || operation.path === selected || operation.path.startsWith(`${selected}/`);
    const sibling =
      operation.op === 'add' &&
      list !== undefined &&
      operation.path.startsWith(`${list}/`) &&
      /^(\d+|-)$/.test(operation.path.slice(list.length + 1));
    if (!inside && !sibling) {
      errors.push(
        `Operation ${String(index + 1)} (${operation.op} ${operation.path}): This path is outside the selected element (${selected}). Change only the selected element, or add a new element next to it.`,
      );
    }
  }
  return errors;
}
