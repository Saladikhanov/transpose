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
export { nodePathToPointer, pointerToNodePath } from './node-path.ts';
export {
  clickableNodes,
  flowLinkSchema,
  linkIsValid,
  type ClickableNode,
  type FlowLink,
} from './flow-links.ts';
export { outlineOf, textOf, type OutlineItem } from './outline.ts';
export { describePatch, type PatchLine } from './patch-describe.ts';
export {
  applyPatch,
  escapeToken,
  MAX_PATCH_OPERATIONS,
  MAX_PATCH_CHARACTERS,
  parsePatch,
  parsePointer,
  patchOperationSchema,
  patchSchema,
  patchScopeErrors,
  valueAtPointer,
  type ParsedPatch,
  type Patch,
  type PatchOperation,
  type PatchResult,
} from './patch.ts';
