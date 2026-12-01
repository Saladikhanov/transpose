import type { ComponentPropsWithRef } from 'react';
import { useField } from '../../shared/field-context.ts';
import { focusRing } from '../../shared/focus.ts';

const fileInputClass = [
  'block w-full min-w-0 cursor-pointer touch-manipulation font-body text-body text-text-muted',
  'file:mr-3 file:min-h-(--input-min-height) file:cursor-pointer file:rounded-(--input-radius) file:border file:border-(color:--input-border)',
  'file:bg-surface-raised file:px-(--input-padding-x) file:font-body file:font-medium file:text-text-primary hover:file:bg-surface-page',
  'aria-invalid:file:border-2 aria-invalid:file:border-feedback-danger',
  'disabled:cursor-not-allowed disabled:opacity-60',
  'rounded-(--input-radius)',
  focusRing,
].join(' ');

/** Props of {@link FileInput}. Takes native file input props, except those that do not fit a file input. */
export type FileInputProps = Omit<
  ComponentPropsWithRef<'input'>,
  'className' | 'style' | 'type' | 'size' | 'accept' | 'defaultValue' | 'placeholder' | 'autoComplete'
> & {
  readonly accept?: string;
  readonly invalid?: boolean;
};

/** A button that opens the file picker, with the chosen file name beside it. Give it a label with `FormField`. */
export function FileInput({ invalid = false, ...props }: FileInputProps) {
  const field = useField();
  return (
    <input
      type="file"
      id={field?.id}
      required={field?.required}
      aria-describedby={field?.describedBy}
      {...props}
      aria-invalid={invalid || field?.invalid || undefined}
      className={fileInputClass}
    />
  );
}
