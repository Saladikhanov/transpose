import { billingTree, signInTree } from '@transpose/manifest/fixtures';
import type { TreeNode } from '@transpose/manifest';

/** Fixture trees and the generated file each one must produce. */
export const FIXTURES: readonly {
  readonly componentName: string;
  readonly tree: TreeNode;
  readonly file: string;
}[] = [
  { componentName: 'SignIn', tree: signInTree, file: 'SignIn.generated.tsx' },
  { componentName: 'Billing', tree: billingTree, file: 'Billing.generated.tsx' },
];
