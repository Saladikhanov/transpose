export { createTreeSchema, NODE_KEYS, propsSchemaFor } from './schema.ts';
export type {
  ComponentNode,
  ComponentSpec,
  Level,
  Manifest,
  PropSpec,
  PropValue,
  TreeNode,
} from './types.ts';
export { validateTree, type TreeError, type TreeResult } from './validate.ts';
export {
  componentIndex,
  getComponent,
  searchComponents,
  type ComponentHit,
  type ComponentLookup,
} from './lookup.ts';
