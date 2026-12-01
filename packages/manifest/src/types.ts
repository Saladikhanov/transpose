/** A prop value that a component tree can hold. */
export type PropValue = string | number | boolean;

/** How a prop is described in the manifest. */
export type PropSpec =
  | {
      readonly kind: 'string';
      readonly name: string;
      readonly required: boolean;
      readonly description: string;
    }
  | {
      readonly kind: 'number';
      readonly name: string;
      readonly required: boolean;
      readonly description: string;
    }
  | {
      readonly kind: 'boolean';
      readonly name: string;
      readonly required: boolean;
      readonly description: string;
      readonly default?: boolean;
    }
  | {
      readonly kind: 'enum';
      readonly name: string;
      readonly required: boolean;
      readonly description: string;
      readonly values: readonly (string | number)[];
      readonly default?: string | number;
    };

/** The atomic level of a component, taken from its folder. */
export type Level = 'atom' | 'molecule' | 'organism' | 'template';

/** One component in the manifest. */
export interface ComponentSpec {
  readonly name: string;
  readonly level: Level;
  readonly description: string;
  readonly acceptsChildren: boolean;
  readonly requiresChildren: boolean;
  readonly slots: readonly string[];
  readonly props: readonly PropSpec[];
  readonly docs: string;
}

/** The whole manifest: every DS component, the allowed icons and the spacing steps. */
export interface Manifest {
  readonly components: readonly ComponentSpec[];
  readonly icons: readonly string[];
  readonly spacing: readonly string[];
}

/** One node of a component tree. A plain string is text. */
export type TreeNode = string | ComponentNode;

/** A DS component in a tree, with its props, named slots and children. */
export interface ComponentNode {
  readonly component: string;
  readonly props?: Readonly<Record<string, PropValue>>;
  readonly slots?: Readonly<Record<string, readonly TreeNode[]>>;
  readonly children?: readonly TreeNode[];
}
