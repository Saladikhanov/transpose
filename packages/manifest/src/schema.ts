import { z } from 'zod';
import type { ComponentSpec, Manifest, PropSpec, TreeNode } from './types.ts';

/** The keys a component node may have. */
export const NODE_KEYS = ['component', 'props', 'slots', 'children'] as const;

function valueSchema(spec: PropSpec): z.ZodType {
  switch (spec.kind) {
    case 'string':
      return z.string();
    case 'number':
      return z.number();
    case 'boolean':
      return z.boolean();
    case 'enum':
      return z.literal(spec.values);
  }
}

/** A strict schema for the props of one component: unknown props and wrong values fail. */
export function propsSchemaFor(
  spec: ComponentSpec,
): z.ZodType<Readonly<Record<string, string | number | boolean>>> {
  const shape = Object.fromEntries(
    spec.props.map((prop) => [prop.name, prop.required ? valueSchema(prop) : valueSchema(prop).optional()]),
  );
  return z.strictObject(shape) as unknown as z.ZodType<Readonly<Record<string, string | number | boolean>>>;
}

/**
 * Builds a zod schema for a whole component tree from the manifest.
 * Use it where a schema object is needed, for example structured model output. Use `validateTree` for readable errors.
 */
export function createTreeSchema(manifest: Manifest): z.ZodType<TreeNode> {
  const node: z.ZodType<TreeNode> = z.lazy(() =>
    z.union([z.string(), componentNode()]),
  ) as unknown as z.ZodType<TreeNode>;
  const children = (spec: ComponentSpec) =>
    spec.requiresChildren ? { children: z.array(node).min(1) } : { children: z.array(node).optional() };
  const components = manifest.components.map((spec) => {
    const requiredProps = spec.props.some((prop) => prop.required);
    const slots = z.strictObject(
      Object.fromEntries(spec.slots.map((slot) => [slot, z.array(node).optional()])),
    );
    return z.strictObject({
      component: z.literal(spec.name),
      props: requiredProps ? propsSchemaFor(spec) : propsSchemaFor(spec).optional(),
      slots: slots.optional(),
      ...(spec.acceptsChildren ? children(spec) : {}),
    });
  });
  const componentNode = () => {
    const [first, ...rest] = components;
    if (first === undefined) throw new Error('The manifest has no components.');
    return z.discriminatedUnion('component', [first, ...rest]);
  };
  return node;
}
