'use client';

import { Button, Stack, Text } from '@transpose/ds';
import { useId, useState } from 'react';
import { outlineRows } from '../lib/selection.ts';

/** Props of {@link OutlineList}. `selected` and `onSelect` use JSON Pointers. */
export interface OutlineListProps {
  readonly tree: unknown;
  readonly selected: string | undefined;
  readonly onSelect: (pointer: string) => void;
}

/**
 * The elements of the screen as a list of buttons, for a person who cannot click in the preview.
 * It is closed at first, so it does not push the preview down. A row reads as `FormField “Email” in Stack, Centered`.
 */
export function OutlineList({ tree, selected, onSelect }: OutlineListProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const rows = outlineRows(tree);
  return (
    <Stack gap="2">
      <div>
        <Button
          variant="ghost"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            setOpen(!open);
          }}
        >
          Choose an element from a list
        </Button>
      </div>
      <div id={listId} hidden={!open}>
        <Stack as="ul" gap="1">
          {rows.map((row) => (
            <li key={row.pointer}>
              <Button
                variant={selected === row.pointer ? 'secondary' : 'ghost'}
                aria-pressed={selected === row.pointer}
                onClick={() => {
                  onSelect(row.pointer);
                }}
              >
                {row.name}
                {row.ancestors !== '' && (
                  <Text as="span" size="caption" tone="muted">
                    {` in ${row.ancestors}`}
                  </Text>
                )}
              </Button>
            </li>
          ))}
        </Stack>
      </div>
    </Stack>
  );
}
