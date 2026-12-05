'use client';

import { nodePathToPointer, pointerToNodePath } from '@transpose/manifest';
import { Button, Heading, Inline, Stack, Text } from '@transpose/ds';
import { useRef, useState } from 'react';
import type { PreviewWidth } from '../lib/preview-messages.ts';
import { describeSelection } from '../lib/selection.ts';
import { OutlineList } from './outline-list.tsx';
import { PreviewFrame } from './preview-frame.tsx';

const WIDTHS: readonly { readonly id: PreviewWidth; readonly label: string }[] = [
  { id: 'phone', label: 'Phone' },
  { id: 'tablet', label: 'Tablet' },
  { id: 'desktop', label: 'Desktop' },
];

/** Props of {@link PreviewPanel}. `selected` is a JSON Pointer to the selected element. Selecting is allowed only when `canSelect`. */
export interface PreviewPanelProps {
  readonly tree: unknown;
  readonly width: PreviewWidth;
  readonly onWidthChange: (width: PreviewWidth) => void;
  readonly canSelect: boolean;
  readonly locked?: boolean;
  readonly selected: string | undefined;
  readonly onSelect: (pointer: string | undefined) => void;
}

/**
 * The preview with its controls: the width, the choice of an element, and what is selected.
 * A click on an element in the frame selects it. The list is the way to select with a keyboard.
 */
export function PreviewPanel({
  tree,
  width,
  onWidthChange,
  canSelect,
  locked = false,
  selected,
  onSelect,
}: PreviewPanelProps) {
  const [outlineVisible, setOutlineVisible] = useState(true);
  const toggle = useRef<HTMLButtonElement>(null);
  const [selecting, setSelecting] = useState(true);
  const active = canSelect && selecting && !locked;
  const selection = selected === undefined ? undefined : describeSelection(tree, selected);

  return (
    <Stack gap="2">
      <Heading level={3} size="heading">
        Preview
      </Heading>
      <Inline gap="2" as="div">
        {WIDTHS.map((item) => (
          <Button
            key={item.id}
            variant={width === item.id ? 'secondary' : 'ghost'}
            aria-pressed={width === item.id}
            onClick={() => {
              onWidthChange(item.id);
            }}
          >
            {item.label}
          </Button>
        ))}
        {canSelect && (
          <Button
            ref={toggle}
            variant={selecting ? 'secondary' : 'ghost'}
            aria-pressed={selecting}
            onClick={() => {
              setSelecting(!selecting);
              onSelect(undefined);
            }}
          >
            Select element
          </Button>
        )}
      </Inline>
      <PreviewFrame
        tree={tree}
        width={width}
        selectable={active}
        selected={active && selected !== undefined ? pointerToNodePath(selected) : undefined}
        onOutline={setOutlineVisible}
        onSelect={(nodePath) => {
          const pointer = nodePathToPointer(nodePath);
          if (pointer !== undefined) onSelect(pointer);
        }}
      />
      {canSelect && (
        <div aria-live="polite">
          <Inline gap="2">
            <Text tone="muted">
              {selection !== undefined
                ? `Selected: ${selection}${outlineVisible ? '' : '. It has no box in the preview, so no outline shows.'}`
                : active
                  ? 'Click an element in the preview, or choose one from the list.'
                  : 'Selecting is off. Turn on “Select element” to choose an element.'}
            </Text>
            {selection !== undefined && (
              <Button
                variant="ghost"
                onClick={() => {
                  onSelect(undefined);
                  toggle.current?.focus();
                }}
              >
                Clear selection
              </Button>
            )}
          </Inline>
        </div>
      )}
      {active && <OutlineList tree={tree} selected={selected} onSelect={onSelect} />}
    </Stack>
  );
}
