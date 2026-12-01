import { validateTree, type ComponentNode, type Manifest, type TreeNode } from '@transpose/manifest';
import builtManifest from '@transpose/manifest/manifest.json' with { type: 'json' };
import { Fragment, type ReactNode } from 'react';
import { errorsByNode } from './node-path.ts';
import { NodeBoundary } from './NodeBoundary.tsx';
import { Placeholder } from './Placeholder.tsx';
import { registry } from './registry.ts';

/** Props of {@link TreeRenderer}. `manifest` defaults to the built Acme DS manifest. */
export interface TreeRendererProps {
  readonly tree: unknown;
  readonly manifest?: Manifest;
}

type Errors = ReadonlyMap<string, readonly string[]>;

const componentName = (node: unknown): string =>
  typeof node === 'object' && node !== null && 'component' in node && typeof node.component === 'string'
    ? node.component
    : 'node';

function renderList(nodes: readonly TreeNode[], path: string, errors: Errors): ReactNode {
  return nodes.map((child, index) => (
    <Fragment key={index}>{renderNode(child, `${path}[${String(index)}]`, errors)}</Fragment>
  ));
}

/**
 * Renders a slot. A one-node slot renders the node without its own boundary, so a parent such as
 * `Dialog.trigger` can pass props and a ref to it. The parent's boundary still catches its errors.
 */
function renderSlot(nodes: readonly TreeNode[], path: string, errors: Errors): ReactNode {
  const [only] = nodes;
  return nodes.length === 1 && only !== undefined
    ? renderNode(only, `${path}[0]`, errors, false)
    : renderList(nodes, path, errors);
}

function renderNode(node: TreeNode, path: string, errors: Errors, boundary = true): ReactNode {
  const own = errors.get(path);
  if (own !== undefined) return <Placeholder component={componentName(node)} reasons={own} />;
  if (typeof node === 'string') return node;
  const { component, props, slots, children }: ComponentNode = node;
  const Component = registry[component];
  if (Component === undefined)
    return <Placeholder component={component} reasons={['It has no renderer entry.']} />;
  const at = (key: string) => (path === '' ? key : `${path}.${key}`);
  const slotProps = Object.fromEntries(
    Object.entries(slots ?? {}).map(([slot, nodes]) => [
      slot,
      renderSlot(nodes, at(`slots.${slot}`), errors),
    ]),
  );
  const element = (
    <Component {...props} {...slotProps}>
      {children === undefined ? undefined : renderList(children, at('children'), errors)}
    </Component>
  );
  return boundary ? <NodeBoundary component={component}>{element}</NodeBoundary> : element;
}

/**
 * Renders a component tree with Acme DS components.
 * A node with an error renders a Placeholder with the reason; the rest of the tree still renders.
 */
export function TreeRenderer({ tree, manifest = builtManifest as Manifest }: TreeRendererProps) {
  const result = validateTree(tree, manifest);
  const errors = result.ok ? new Map<string, readonly string[]>() : errorsByNode(result.errors);
  return <>{renderNode(tree as TreeNode, '', errors)}</>;
}
