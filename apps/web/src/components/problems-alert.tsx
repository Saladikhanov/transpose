'use client';

import { Badge, Inline, Text } from '@transpose/ds';
import { countPlaceholders } from '@transpose/renderer';

/**
 * Says how many placeholders the tree on show has, after a build that ended with problems.
 * It follows the tree on show, so an edit that fixes a problem lowers the number. With none left, it says so.
 */
export function ProblemsAlert({ tree }: { readonly tree: unknown }) {
  const count = countPlaceholders(tree);
  if (count === 0) {
    return <Text tone="muted">All the problems of the first build are fixed.</Text>;
  }
  return (
    <Inline gap="2">
      <Badge tone="danger">{`${String(count)} ${count === 1 ? 'placeholder' : 'placeholders'}`}</Badge>
      <Text tone="danger">Some parts do not match the design system. They show as placeholders.</Text>
    </Inline>
  );
}
