'use client';

import { Badge } from '@transpose/ds';
import { countPlaceholders } from '@transpose/renderer';

/** The number of placeholders that the preview shows for a tree. */
export function ProblemsBadge({ tree }: { readonly tree: unknown }) {
  const count = countPlaceholders(tree);
  return <Badge tone="danger">{`${String(count)} ${count === 1 ? 'placeholder' : 'placeholders'}`}</Badge>;
}
