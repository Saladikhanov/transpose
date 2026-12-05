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
export { outlineOf, textOf, type OutlineItem } from './outline.ts';
export { describePatch, type PatchLine } from './patch-describe.ts';
export {
  applyPatch,
  escapeToken,
  MAX_PATCH_OPERATIONS,
  parsePointer,
  patchOperationSchema,
  patchSchema,
  patchScopeErrors,
  valueAtPointer,
  type Patch,
  type PatchOperation,
  type PatchResult,
} from './patch.ts';
