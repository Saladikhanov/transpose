'use client';

import { describePatch } from '@transpose/manifest';
import { Badge, Button, Inline, Panel, Stack, Text } from '@transpose/ds';
import type { Proposal } from '../lib/edit-progress.ts';

/** Props of {@link DiffCard}. `tree` is the tree on show, which the patch would change. */
export interface DiffCardProps {
  readonly tree: unknown;
  readonly proposal: Proposal;
  readonly applying: boolean;
  readonly error: string | undefined;
  readonly onApply: () => void;
  readonly onDiscard: () => void;
}

/**
 * The proposed change, line by line, with the value before and after. The summary is the title, but the lines are the
 * truth: the summary comes from the model and can describe the change wrongly. Nothing changes until **Apply change**.
 */
export function DiffCard({ tree, proposal, applying, error, onApply, onDiscard }: DiffCardProps) {
  const lines = describePatch(tree, proposal.patch);
  return (
    <Panel title="Proposed change" description={proposal.summary} headingLevel={4}>
      <Stack gap="3">
        <Inline gap="2">
          <Badge>Not applied yet</Badge>
          <Text size="caption" tone="muted">
            The screen changes only when you apply it.
          </Text>
        </Inline>
        {lines === undefined ? (
          <Text tone="danger">
            This change cannot be shown, so it cannot be applied. Discard it and try again.
          </Text>
        ) : (
          <Stack as="ul" gap="2">
            {lines.map((line, index) => (
              <li key={`${line.path}-${String(index)}`}>
                <Text>{line.text}</Text>
              </li>
            ))}
          </Stack>
        )}
        {error !== undefined && (
          <div role="alert">
            <Text tone="danger">{error}</Text>
          </div>
        )}
        <Inline gap="2">
          <Button variant="primary" autoFocus disabled={lines === undefined || applying} onClick={onApply}>
            {applying ? 'Applying…' : 'Apply change'}
          </Button>
          <Button disabled={applying} onClick={onDiscard}>
            Discard
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
