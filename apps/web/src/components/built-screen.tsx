'use client';

import { Button, Inline, Stack, Text } from '@transpose/ds';
import { useState } from 'react';
import type { ScreenIds } from '../lib/api.ts';
import type { PreviewWidth } from '../lib/preview-messages.ts';
import { describeSelection } from '../lib/selection.ts';
import { useEdit } from '../lib/use-edit.ts';
import { useTreeHistory } from '../lib/use-tree-history.ts';
import { EditPanel } from './edit-panel.tsx';
import { PreviewPanel } from './preview-panel.tsx';

/** Props of {@link BuiltScreen}. `built` is the tree that Map made. Mount it with a `key` for each build, so a new build starts clean. */
export interface BuiltScreenProps {
  readonly ids: ScreenIds | undefined;
  readonly built: unknown;
  readonly width: PreviewWidth;
  readonly onWidthChange: (width: PreviewWidth) => void;
}

/**
 * The built screen: the preview, the choice of an element, and the chat edit for it. The tree on show changes only when
 * the person applies a proposed change or undoes one. Choosing another element drops a proposal that is not applied.
 */
export function BuiltScreen({ ids, built, width, onWidthChange }: BuiltScreenProps) {
  const history = useTreeHistory(ids, built);
  const edit = useEdit(ids);
  const [selected, setSelected] = useState<string | undefined>();
  const valid =
    selected !== undefined && describeSelection(history.tree, selected) !== undefined ? selected : undefined;
  const [changed, setChanged] = useState<'applied' | 'undone' | undefined>();

  const select = (pointer: string | undefined) => {
    edit.reset();
    setChanged(undefined);
    setSelected(pointer);
  };

  return (
    <Stack gap="4">
      <PreviewPanel
        tree={history.tree}
        width={width}
        onWidthChange={onWidthChange}
        canSelect
        selected={valid}
        onSelect={select}
      />

      <Inline gap="3">
        <Button
          disabled={!history.canUndo || history.saving}
          onClick={() => {
            edit.reset();
            setSelected(undefined);
            void history.undo().then(() => {
              setChanged('undone');
            });
          }}
        >
          Undo last change
        </Button>
        <div aria-live="polite">
          {changed === 'applied' && <Text tone="muted">Change applied.</Text>}
          {changed === 'undone' && <Text tone="muted">Change undone.</Text>}
        </div>
      </Inline>
      {history.message !== undefined && (
        <div role="alert">
          <Text tone="danger">{history.message}</Text>
        </div>
      )}

      {valid !== undefined && (
        <EditPanel
          key={valid}
          tree={history.tree}
          phase={edit.phase}
          progress={edit.progress}
          message={edit.message}
          applying={history.saving}
          applyError={history.message}
          onAsk={(instruction) => {
            setChanged(undefined);
            void edit.ask(valid, instruction);
          }}
          onCancel={edit.cancel}
          onApply={() => {
            const patch = edit.progress.proposal?.patch;
            if (patch === undefined) return;
            void history.apply(patch).then((saved) => {
              if (!saved) return;
              edit.reset();
              setSelected(undefined);
              setChanged('applied');
            });
          }}
          onDiscard={edit.reset}
        />
      )}
    </Stack>
  );
}
