'use client';

import type { Manifest } from '@transpose/manifest';
import { validateTree } from '@transpose/manifest';
import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import { Badge } from '@transpose/ds';

/** The number of problems in a component tree. The preview shows each problem as a placeholder. */
export function ProblemsBadge({ tree }: { readonly tree: unknown }) {
  const result = validateTree(tree, manifestJson as unknown as Manifest);
  const count = result.ok ? 0 : result.errors.length;
  return <Badge tone="danger">{`${String(count)} ${count === 1 ? 'problem' : 'problems'}`}</Badge>;
}
