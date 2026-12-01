import type { z } from 'zod';
import { NODE_KEYS, propsSchemaFor } from './schema.ts';
import type { ComponentSpec, Manifest, TreeNode } from './types.ts';

/** One problem in a tree, with the JSON path to it. */
export interface TreeError {
  readonly path: string;
  readonly message: string;
}

/** The result of `validateTree`: the tree when valid, or every error. */
export type TreeResult =
  { readonly ok: true; readonly tree: TreeNode } | { readonly ok: false; readonly errors: TreeError[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const join = (path: string, key: string | number): string =>
  typeof key === 'number' ? `${path}[${String(key)}]` : path === '' ? key : `${path}.${key}`;

function propErrors(issues: readonly z.core.$ZodIssue[], path: string): TreeError[] {
  return issues.flatMap((issue) => {
    const at = issue.path.reduce<string>((acc, key) => join(acc, String(key)), join(path, 'props'));
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ path: join(at, key), message: `Unknown prop "${key}".` }));
    }
    const prop = issue.path[0];
    return [
      { path: at, message: prop === undefined ? issue.message : `Prop "${String(prop)}": ${issue.message}` },
    ];
  });
}

function nodeList(value: unknown, path: string, specs: ReadonlyMap<string, ComponentSpec>): TreeError[] {
  if (!Array.isArray(value)) return [{ path, message: 'Expected an array of nodes.' }];
  return value.flatMap((child, index) => checkNode(child, join(path, index), specs));
}

function checkNode(node: unknown, path: string, specs: ReadonlyMap<string, ComponentSpec>): TreeError[] {
  if (typeof node === 'string') return [];
  if (!isRecord(node) || typeof node.component !== 'string') {
    return [{ path, message: 'Expected text or an object with a "component" name.' }];
  }
  const errors: TreeError[] = Object.keys(node)
    .filter((key) => !NODE_KEYS.some((allowed) => allowed === key))
    .map((key) => ({
      path: join(path, key),
      message: `Unknown key "${key}". Allowed: ${NODE_KEYS.join(', ')}.`,
    }));
  const spec = specs.get(node.component);
  if (spec === undefined)
    return [...errors, { path: join(path, 'component'), message: `Unknown component "${node.component}".` }];

  const props = propsSchemaFor(spec).safeParse(node.props ?? {});
  if (!props.success) errors.push(...propErrors(props.error.issues, path));

  if (node.slots !== undefined) {
    if (!isRecord(node.slots))
      errors.push({ path: join(path, 'slots'), message: 'Expected an object of slots.' });
    else
      for (const [slot, value] of Object.entries(node.slots)) {
        const at = join(join(path, 'slots'), slot);
        if (!spec.slots.includes(slot))
          errors.push({ path: at, message: `Unknown slot "${slot}" on ${spec.name}.` });
        else errors.push(...nodeList(value, at, specs));
      }
  }

  const at = join(path, 'children');
  if (node.children !== undefined && !spec.acceptsChildren) {
    errors.push({ path: at, message: `${spec.name} takes no children.` });
  } else if (spec.requiresChildren && (!Array.isArray(node.children) || node.children.length === 0)) {
    errors.push({ path: at, message: `${spec.name} needs children.` });
  } else if (node.children !== undefined) {
    errors.push(...nodeList(node.children, at, specs));
  }
  return errors;
}

/** Checks a tree against the manifest. Every error has a JSON path, for example `children[2].props.variant`. */
export function validateTree(tree: unknown, manifest: Manifest): TreeResult {
  const specs = new Map(manifest.components.map((spec) => [spec.name, spec]));
  const errors = checkNode(tree, '', specs).map((error) => ({
    ...error,
    path: error.path === '' ? 'root' : error.path,
  }));
  return errors.length === 0 ? { ok: true, tree: tree as TreeNode } : { ok: false, errors };
}
