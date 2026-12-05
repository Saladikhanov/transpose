'use client';

import { Button, Stack, Text } from '@transpose/ds';
import { outlineRows } from '../lib/selection.ts';

/** Props of {@link OutlineList}. `selected` and `onSelect` use JSON Pointers. */
export interface OutlineListProps {
  readonly tree: unknown;
  readonly selected: string | undefined;
  readonly onSelect: (pointer: string) => void;
}

/**
 * The elements of the screen as a list of buttons, for a person who cannot click in the preview.
 * It is closed at first, so it does not push the preview down.
 */
export function OutlineList({ tree, selected, onSelect }: OutlineListProps) {
  const rows = outlineRows(tree);
  return (
    <details>
      <summary>
        <Text as="span">Choose an element from a list</Text>
      </summary>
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
              {row.text === undefined ? row.chain : `${row.chain} “${row.text}”`}
            </Button>
          </li>
        ))}
      </Stack>
    </details>
  );
}
