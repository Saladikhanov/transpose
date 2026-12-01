import { ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import type { ReactNode } from 'react';
import { usePortalContainer } from '../../provider/AcmeProvider.tsx';
import { useField } from '../../shared/field-context.ts';
import { focusRing } from '../../shared/focus.ts';

const triggerClass = [
  'inline-flex w-full min-w-0 touch-manipulation items-center justify-between gap-2 border',
  'min-h-(--input-min-height) px-(--input-padding-x) rounded-(--input-radius) border-(color:--input-border)',
  'bg-surface-raised font-body text-body text-text-primary data-[placeholder]:text-text-muted',
  'aria-invalid:border-2 aria-invalid:border-feedback-danger',
  'disabled:cursor-not-allowed disabled:opacity-60',
  focusRing,
].join(' ');

/** Props of {@link Select}. Put `SelectOption` items inside. Give it a label: use `FormField`, or `aria-label`. */
export interface SelectProps {
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly invalid?: boolean;
  readonly name?: string;
  readonly id?: string;
  readonly 'aria-label'?: string;
  readonly children: ReactNode;
}

/** A choice of one value from a list that opens on click or keyboard. */
export function Select({
  placeholder,
  invalid = false,
  id,
  required,
  'aria-label': ariaLabel,
  children,
  ...state
}: SelectProps) {
  const field = useField();
  const container = usePortalContainer();
  return (
    <RadixSelect.Root {...state} required={required ?? field?.required}>
      <RadixSelect.Trigger
        id={id ?? field?.id}
        aria-label={ariaLabel}
        aria-describedby={field?.describedBy}
        aria-invalid={invalid || field?.invalid || undefined}
        className={triggerClass}
      >
        <span className="min-w-0 truncate">
          <RadixSelect.Value placeholder={placeholder} />
        </span>
        <RadixSelect.Icon>
          <ChevronDown className="size-4 shrink-0" aria-hidden />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal container={container}>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-(--input-radius) border border-(color:--input-border) bg-surface-raised font-body text-body text-text-primary"
        >
          <RadixSelect.Viewport className="p-1">{children}</RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
