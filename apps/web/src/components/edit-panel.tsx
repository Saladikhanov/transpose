'use client';

import { Button, FormField, Inline, Input, Spinner, Stack, Text } from '@transpose/ds';
import { useRef, useState } from 'react';
import type { EditPhase } from '../lib/use-edit.ts';
import type { EditProgress } from '../lib/edit-progress.ts';
import { DiffCard } from './diff-card.tsx';

/** Props of {@link EditPanel}. `tree` is the tree on show. Mount it with a `key` for the selected element, so a new selection starts empty. */
export interface EditPanelProps {
  readonly tree: unknown;
  readonly phase: EditPhase;
  readonly progress: EditProgress;
  readonly message: string | undefined;
  readonly applying: boolean;
  readonly applyError: string | undefined;
  readonly onAsk: (instruction: string) => void;
  readonly onCancel: () => void;
  readonly onApply: () => void;
  readonly onDiscard: () => void;
}

/**
 * Asks for a change to the selected element: one instruction, then a proposed change to apply or discard.
 * Only **Apply change** changes the screen (rule ai-layer 5).
 */
export function EditPanel(props: EditPanelProps) {
  const { tree, phase, progress, message, applying, applyError } = props;
  const [instruction, setInstruction] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const asking = phase === 'asking';
  const proposal = phase === 'proposed' ? progress.proposal : undefined;

  return (
    <Stack gap="3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (instruction.trim() !== '' && !asking && !applying) props.onAsk(instruction.trim());
        }}
      >
        <Stack gap="3">
          <FormField label="What should change?" hint="For example: make this button secondary.">
            <Input
              ref={input}
              name="instruction"
              value={instruction}
              maxLength={500}
              autoComplete="off"
              disabled={asking || applying}
              onChange={(event) => {
                setInstruction(event.target.value);
              }}
            />
          </FormField>
          <Inline>
            <Button
              type="submit"
              variant={proposal === undefined ? 'primary' : 'secondary'}
              disabled={instruction.trim() === '' || asking || applying}
            >
              Ask for a change
            </Button>
          </Inline>
        </Stack>
      </form>

      <div aria-live="polite">
        {asking && <Text tone="muted">{progress.note ?? 'Asking the model…'}</Text>}
      </div>

      {asking && (
        <Inline gap="3" justify="between">
          <Spinner label="Asking the model" />
          <Button autoFocus onClick={props.onCancel}>
            Cancel
          </Button>
        </Inline>
      )}

      {(phase === 'failed' || phase === 'stopped') && (
        <div role="alert">
          <Stack gap="3">
            <Text tone={phase === 'stopped' ? 'muted' : 'danger'}>
              {phase === 'stopped' ? 'Stopped. Nothing was changed.' : message}
            </Text>
            <Inline>
              <Button
                variant="primary"
                autoFocus
                disabled={instruction.trim() === ''}
                onClick={() => {
                  props.onAsk(instruction.trim());
                }}
              >
                Try again
              </Button>
            </Inline>
          </Stack>
        </div>
      )}

      {proposal !== undefined && (
        <DiffCard
          tree={tree}
          proposal={proposal}
          applying={applying}
          error={applyError}
          onApply={props.onApply}
          onDiscard={() => {
            props.onDiscard();
            input.current?.focus();
          }}
        />
      )}
    </Stack>
  );
}
