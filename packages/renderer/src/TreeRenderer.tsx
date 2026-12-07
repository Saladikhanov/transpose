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
  readonly selectable?: boolean;
}

type Errors = ReadonlyMap<string, readonly string[]>;

interface Context {
  readonly errors: Errors;
  readonly selectable: boolean;
}

/** The attribute that marks a node in `selectable` mode. Its value is the node path, for example `children[0].children[2]`. */
export const NODE_PATH_ATTRIBUTE = 'data-node-path';

const componentName = (node: unknown): string =>
  typeof node === 'object' && node !== null && 'component' in node && typeof node.component === 'string'
    ? node.component
    : 'node';

function renderList(nodes: readonly TreeNode[], path: string, context: Context): ReactNode {
  return nodes.map((child, index) => (
    <Fragment key={index}>{renderNode(child, `${path}[${String(index)}]`, context)}</Fragment>
  ));
}

/**
 * Renders a slot. An empty slot renders nothing, so the component sees the slot as not given. A one-node slot renders the node without its own boundary, so a parent such as
 * `Dialog.trigger` can pass props and a ref to it. The parent's boundary still catches its errors.
 */
function renderSlot(nodes: readonly TreeNode[], path: string, context: Context): ReactNode {
  // Why: an empty slot must be `undefined`, not `[]`. Dialog treats `trigger: []` as a trigger and Radix then fails to slot onto it.
  if (nodes.length === 0) return undefined;
  const [only] = nodes;
  return nodes.length === 1 && only !== undefined
    ? renderNode(only, `${path}[0]`, context, false)
    : renderList(nodes, path, context);
}

/**
 * In `selectable` mode, a node is inside a `span` with `display: contents`. The span has no box, so the layout does not
 * change, and a click inside the node can find the nearest marked span (decision `preview-selection-with-wrapper-nodes`).
 * A node that has no boundary (a one-node slot) gets no span, because its parent passes props and a ref to it.
 */
function mark(content: ReactNode, path: string, context: Context, boundary: boolean): ReactNode {
  if (!context.selectable || !boundary) return content;
  return (
    <span {...{ [NODE_PATH_ATTRIBUTE]: path }} style={{ display: 'contents' }}>
      {content}
    </span>
  );
}

function renderNode(node: TreeNode, path: string, context: Context, boundary = true): ReactNode {
  const own = context.errors.get(path);
  if (own !== undefined) {
    return mark(<Placeholder component={componentName(node)} reasons={own} />, path, context, boundary);
  }
  if (typeof node === 'string') return node;
  const { component, props, slots, children }: ComponentNode = node;
  const Component = registry[component];
  if (Component === undefined) {
    return mark(
      <Placeholder component={component} reasons={['It has no renderer entry.']} />,
      path,
      context,
      boundary,
    );
  }
  const at = (key: string) => (path === '' ? key : `${path}.${key}`);
  const slotProps = Object.fromEntries(
    Object.entries(slots ?? {}).map(([slot, nodes]) => [
      slot,
      renderSlot(nodes, at(`slots.${slot}`), context),
    ]),
  );
  const element = (
    <Component {...props} {...slotProps}>
      {children === undefined ? undefined : renderList(children, at('children'), context)}
    </Component>
  );
  return boundary
    ? mark(<NodeBoundary component={component}>{element}</NodeBoundary>, path, context, boundary)
    : element;
}

/**
 * Renders a component tree with Acme DS components.
 * A node with an error renders a Placeholder with the reason; the rest of the tree still renders.
 * With `selectable`, each node carries its path in `data-node-path`, so a page can find the node under a click.
 */
export function TreeRenderer({
  tree,
  manifest = builtManifest as Manifest,
  selectable = false,
}: TreeRendererProps) {
  const result = validateTree(tree, manifest);
  const errors = result.ok ? new Map<string, readonly string[]>() : errorsByNode(result.errors);
  return <>{renderNode(tree as TreeNode, '', { errors, selectable })}</>;
}
