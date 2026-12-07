'use client';

import { Badge, Button, Heading, Image, Inline, Spinner, Split, Stack, Text } from '@transpose/ds';
import type { SemanticElement, SemanticTree } from '@transpose/events';
import { useState, type ReactNode } from 'react';
import type { Progress } from '../lib/progress.ts';
import type { ElementDraft } from '../lib/tree-edit.ts';
import type { Phase, Screenshot } from '../lib/use-flow.ts';
import dynamic from 'next/dynamic';
import type { DialogTarget } from './element-dialog.tsx';
import { BuildPanel, type BuildPanelProps } from './build-panel.tsx';
import { PlanEditor } from './plan-editor.tsx';

const ElementDialog = dynamic(() => import('./element-dialog.tsx').then((module) => module.ElementDialog), {
  ssr: false,
});

/** Props of {@link ReviewView}. */
export interface ReviewViewProps {
  readonly phase: Phase;
  readonly screenshot: Screenshot;
  readonly progress: Progress;
  readonly tree: SemanticTree | undefined;
  readonly message: string | undefined;
  readonly build: BuildPanelProps;
  readonly strip: ReactNode;
  readonly onCancel: () => void;
  readonly onRetry: () => void;
  readonly onReset: () => void;
  readonly onApprove: () => void;
  readonly onSave: (id: string, draft: ElementDraft) => void;
  readonly onRemove: (id: string) => void;
  readonly onMove: (id: string, direction: 'up' | 'down') => void;
  readonly onAdd: (regionId: string, draft: ElementDraft) => void;
}

function titleOf(phase: Phase, tree: SemanticTree | undefined): string {
  if (phase === 'approved') return 'Plan approved';
  if (tree !== undefined) return tree.screen.title;
  return phase === 'queued' ? 'Waiting for the earlier screens' : 'Reading the screenshot';
}

function countElements(progress: Progress): number {
  return progress.regions.reduce((total, region) => total + region.elements.length, 0);
}

/** The screenshot beside its plan: it streams in, then the person reviews it and approves it. */
export function ReviewView(props: ReviewViewProps) {
  const { phase, screenshot, progress, tree, message } = props;
  const [target, setTarget] = useState<DialogTarget | undefined>();
  const busy = phase === 'queued' || phase === 'analyzing';
  const canEdit = phase === 'review' && tree !== undefined;

  return (
    <Split
      mediaLabel="Your screenshot"
      media={
        <Image
          src={screenshot.url}
          alt={`Screenshot: ${screenshot.name}`}
          width={screenshot.width}
          height={screenshot.height}
          framed
        />
      }
    >
      {props.strip}
      <Stack gap="2">
        <Heading level={1} size="title">
          {titleOf(phase, tree)}
        </Heading>
        {tree !== undefined && phase !== 'approved' && <Text tone="muted">{tree.screen.summary}</Text>}
        {phase === 'approved' && (
          <Inline gap="3">
            <Badge tone="accent">Saved</Badge>
            <Text tone="muted">Your plan is saved.</Text>
          </Inline>
        )}
      </Stack>

      <div aria-live="polite">
        {busy && (
          <Text tone="muted">
            {progress.note ??
              (phase === 'queued'
                ? 'This screen is read after the one before it.'
                : 'Reading the screenshot…')}
          </Text>
        )}
        {phase === 'review' && <Text tone="muted">Plan ready. Review it, then approve it.</Text>}
      </div>

      {phase === 'analyzing' && (
        <Text tone="muted">{`Found ${String(countElements(progress))} elements so far…`}</Text>
      )}

      {busy && (
        <Inline gap="3" justify="between">
          <Spinner label={phase === 'queued' ? 'Waiting' : 'Reading'} />
          <Button onClick={props.onCancel}>Cancel</Button>
        </Inline>
      )}

      {(phase === 'failed' || phase === 'stopped' || message !== undefined) && (
        <div role="alert">
          <Stack gap="3">
            <Text tone={phase === 'stopped' ? 'muted' : 'danger'}>
              {phase === 'stopped' ? 'Stopped. Nothing was saved.' : message}
            </Text>
            {(phase === 'failed' || phase === 'stopped') && (
              <Inline gap="2">
                <Button variant="primary" onClick={props.onRetry}>
                  Try again
                </Button>
                <Button onClick={props.onReset}>Start over</Button>
              </Inline>
            )}
          </Stack>
        </div>
      )}

      {phase === 'approved' && <BuildPanel {...props.build} />}

      <PlanEditor
        regions={tree?.regions ?? progress.regions}
        {...(canEdit
          ? {
              actions: {
                onEdit: (element: SemanticElement) => {
                  setTarget({ type: 'edit', element });
                },
                onMove: props.onMove,
                onAdd: (regionId: string) => {
                  setTarget({ type: 'add', regionId });
                },
              },
            }
          : {})}
      />

      {phase === 'review' && (
        <Inline gap="2">
          <Button variant="primary" onClick={props.onApprove}>
            Approve plan
          </Button>
          <Button onClick={props.onReset}>Start over</Button>
        </Inline>
      )}
      {phase === 'saving' && (
        <Button variant="primary" disabled>
          Saving…
        </Button>
      )}
      {phase === 'approved' && <Button onClick={props.onReset}>Start over</Button>}

      {target !== undefined && (
        <ElementDialog
          key={target.type === 'edit' ? target.element.id : target.regionId}
          target={target}
          onClose={() => {
            setTarget(undefined);
          }}
          onSave={(draft) => {
            if (target.type === 'edit') props.onSave(target.element.id, draft);
            else props.onAdd(target.regionId, draft);
            setTarget(undefined);
          }}
          onDelete={() => {
            if (target.type === 'edit') props.onRemove(target.element.id);
            setTarget(undefined);
          }}
        />
      )}
    </Split>
  );
}
