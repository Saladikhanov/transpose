'use client';

import { Button, Inline, Stack, Text } from '@transpose/ds';
import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import type { ScreenIds } from '../lib/api.ts';
import type { PreviewWidth } from '../lib/preview-messages.ts';
import { describeSelection } from '../lib/selection.ts';
import { useEdit } from '../lib/use-edit.ts';
import { useTreeHistory } from '../lib/use-tree-history.ts';
import { EditPanel } from './edit-panel.tsx';
import { PreviewPanel } from './preview-panel.tsx';

const ProblemsAlert = dynamic(() => import('./problems-alert.tsx').then((module) => module.ProblemsAlert), {
  ssr: false,
});

/** Props of {@link BuiltScreen}. `built` is the tree that Map made. Mount it with a `key` for each build, so a new build starts clean. */
export interface BuiltScreenProps {
  readonly ids: ScreenIds | undefined;
  readonly built: unknown;
  readonly fallback: boolean;
  readonly width: PreviewWidth;
  readonly onWidthChange: (width: PreviewWidth) => void;
}

/**
 * The built screen: the preview, the choice of an element, and the chat edit for it. The tree on show is the tree that the
 * server saved, and it changes only when the person applies a proposed change or undoes one. While a tree is being saved,
 * nothing can be selected or asked, so a proposal is always for the tree on show. Choosing another element drops a
 * proposal that is not applied. After Apply or Undo, the focus goes to the status line, so it is read and not lost.
 */
export function BuiltScreen({ ids, built, fallback, width, onWidthChange }: BuiltScreenProps) {
  const history = useTreeHistory(ids, built);
  const edit = useEdit(ids);
  const [selected, setSelected] = useState<string | undefined>();
  const [changed, setChanged] = useState<'applied' | 'undone' | undefined>();
  const status = useRef<HTMLDivElement>(null);
  const valid =
    selected !== undefined && describeSelection(history.tree, selected) !== undefined ? selected : undefined;
  const proposing = edit.phase === 'proposed';

  const select = (pointer: string | undefined) => {
    edit.reset();
    history.clearMessage();
    setChanged(undefined);
    setSelected(pointer);
  };
  const done = (what: 'applied' | 'undone') => {
    setChanged(what);
    window.requestAnimationFrame(() => status.current?.focus());
  };

  return (
    <Stack gap="4">
      {fallback && <ProblemsAlert tree={history.tree} />}
      <PreviewPanel
        tree={history.tree}
        width={width}
        onWidthChange={onWidthChange}
        canSelect
        locked={history.saving}
        selected={valid}
        onSelect={select}
      />

      <Inline gap="3">
        <Button
          disabled={!history.canUndo}
          onClick={() => {
            if (history.saving) return;
            edit.reset();
            setSelected(undefined);
            void history.undo().then((undone) => {
              if (undone) done('undone');
            });
          }}
        >
          Undo last change
        </Button>
        <div ref={status} tabIndex={-1}>
          {changed === 'applied' && <Text tone="muted">Change applied.</Text>}
          {changed === 'undone' && <Text tone="muted">Change undone.</Text>}
        </div>
      </Inline>
      {history.message !== undefined && !proposing && (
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
          applyError={proposing ? history.message : undefined}
          onAsk={(instruction) => {
            setChanged(undefined);
            history.clearMessage();
            void edit.ask(valid, instruction);
          }}
          onCancel={edit.cancel}
          onApply={() => {
            const patch = edit.progress.proposal?.patch;
            if (patch === undefined || history.saving) return;
            void history.apply(patch).then((saved) => {
              if (!saved) return;
              edit.reset();
              setSelected(undefined);
              done('applied');
            });
          }}
          onDiscard={edit.reset}
        />
      )}
    </Stack>
  );
}
