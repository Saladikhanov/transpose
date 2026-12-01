'use client';

import { Centered, FileInput, FormField, Heading, Icon, Inline, Stack, Text } from '@transpose/ds';

/** Props of {@link UploadView}. */
export interface UploadViewProps {
  readonly error: string | undefined;
  readonly onChoose: (file: File) => void;
}

/** The first page: one task, choose a screenshot. The analysis starts as soon as a file is chosen. */
export function UploadView({ error, onChoose }: UploadViewProps) {
  return (
    <Centered width="md">
      <Stack gap="3">
        <Heading level={1} size="title">
          Rebuild a screen in your design system
        </Heading>
        <Text tone="muted">
          Choose a screenshot. Transpose reads it, shows you a plan, and builds the screen only after you
          approve.
        </Text>
      </Stack>
      <FormField
        label="Screenshot"
        hint="PNG, JPEG or WebP, up to 5 MB."
        {...(error === undefined ? {} : { error })}
      >
        <FileInput
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen !== undefined) onChoose(chosen);
          }}
        />
      </FormField>
      <Inline gap="2">
        <Icon name="lock" size="sm" tone="muted" />
        <Text size="caption" tone="muted">
          Screenshots are deleted after 24 hours.
        </Text>
      </Inline>
    </Centered>
  );
}
