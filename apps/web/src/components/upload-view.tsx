'use client';

import {
  Button,
  Centered,
  FileInput,
  FormField,
  Heading,
  Icon,
  Inline,
  Spinner,
  Stack,
  Text,
} from '@transpose/ds';
import { useEffect, useRef } from 'react';
import { MAX_SCREENSHOTS, type StagedFile } from '../lib/flow-files.ts';

/** Props of {@link UploadView}. */
export interface UploadViewProps {
  readonly staged: readonly StagedFile[];
  readonly message: string | undefined;
  readonly uploading: boolean;
  readonly onAdd: (files: File[]) => void;
  readonly onMove: (index: number, direction: 'up' | 'down') => void;
  readonly onRemove: (index: number) => void;
  readonly onStart: () => void;
}

/**
 * The first page: choose 1 to 5 screenshots of one flow, put them in order, then Start.
 * Nothing is sent before Start, so the person can still change the order or remove a screenshot.
 */
export function UploadView({
  staged,
  message,
  uploading,
  onAdd,
  onMove,
  onRemove,
  onStart,
}: UploadViewProps) {
  const full = staged.length >= MAX_SCREENSHOTS;
  const list = useRef<HTMLDivElement>(null);
  const focusNext = useRef<{ key: string | undefined; action: string } | undefined>(undefined);

  useEffect(() => {
    const wanted = focusNext.current;
    focusNext.current = undefined;
    if (wanted?.key === undefined) return;
    const row = `[data-row="${wanted.key}"]`;
    const enabled = (action: string) =>
      list.current?.querySelector<HTMLButtonElement>(`${row}[data-action="${action}"]:not(:disabled)`);
    (enabled(wanted.action) ?? enabled('down') ?? enabled('up') ?? enabled('remove'))?.focus();
  }, [staged]);

  const move = (index: number, direction: 'up' | 'down') => {
    focusNext.current = { key: staged[index]?.key, action: direction };
    onMove(index, direction);
  };
  const remove = (index: number) => {
    focusNext.current = { key: (staged[index + 1] ?? staged[index - 1])?.key, action: 'remove' };
    onRemove(index);
  };
  return (
    <Centered width="md">
      <Stack gap="3">
        <Heading level={1} size="title">
          Rebuild a flow in your design system
        </Heading>
        <Text tone="muted">
          Choose 1 to 5 screenshots of one flow, in order. Transpose reads each one, shows you a plan, and
          builds a screen only after you approve it.
        </Text>
      </Stack>
      {!full && (
        <FormField
          label="Screenshots"
          hint="PNG, JPEG or WebP, up to 5 MB each. You can choose more than one."
          {...(message === undefined ? {} : { error: message })}
        >
          <FileInput
            multiple
            accept="image/png,image/jpeg,image/webp"
            disabled={uploading}
            onChange={(event) => {
              const chosen = Array.from(event.target.files ?? []);
              event.target.value = '';
              if (chosen.length > 0) onAdd(chosen);
            }}
          />
        </FormField>
      )}
      {full && message !== undefined && (
        <div role="alert">
          <Text tone="danger">{message}</Text>
        </div>
      )}
      {staged.length > 0 && (
        <Stack gap="3">
          <Heading level={2} size="heading">
            {`Your flow, ${String(staged.length)} of ${String(MAX_SCREENSHOTS)} screens`}
          </Heading>
          <div ref={list}>
            <Stack as="ul" gap="2">
              {staged.map((item, index) => (
                <li key={item.key}>
                  <Stack gap="1">
                    <Text weight="medium" truncate>{`${String(index + 1)}. ${item.file.name}`}</Text>
                    <Inline gap="1">
                      <Button
                        variant="ghost"
                        disabled={uploading || index === 0}
                        aria-label={`Move up: ${item.file.name}`}
                        data-row={item.key}
                        data-action="up"
                        onClick={() => {
                          move(index, 'up');
                        }}
                      >
                        <Icon name="chevron-up" />
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={uploading || index === staged.length - 1}
                        aria-label={`Move down: ${item.file.name}`}
                        data-row={item.key}
                        data-action="down"
                        onClick={() => {
                          move(index, 'down');
                        }}
                      >
                        <Icon name="chevron-down" />
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={uploading}
                        aria-label={`Remove: ${item.file.name}`}
                        data-row={item.key}
                        data-action="remove"
                        onClick={() => {
                          remove(index);
                        }}
                      >
                        <Icon name="x" />
                      </Button>
                    </Inline>
                  </Stack>
                </li>
              ))}
            </Stack>
          </div>
          <Inline gap="3">
            <Button variant="primary" disabled={uploading} onClick={onStart}>
              Start
            </Button>
            {uploading && <Spinner label="Uploading" />}
          </Inline>
        </Stack>
      )}
      <Inline gap="2">
        <Icon name="lock" size="sm" tone="muted" />
        <Text size="caption" tone="muted">
          Screenshots are deleted after 24 hours.
        </Text>
      </Inline>
    </Centered>
  );
}
