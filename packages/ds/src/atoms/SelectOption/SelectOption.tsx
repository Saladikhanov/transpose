import { Check } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';

/** Props of {@link SelectOption}. */
export interface SelectOptionProps {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

/** One value in a `Select`. Use it only inside a `Select`. */
export function SelectOption({ value, label, disabled }: SelectOptionProps) {
  return (
    <RadixSelect.Item
      value={value}
      disabled={disabled}
      className="relative flex min-h-(--size-touch-target) cursor-pointer touch-manipulation items-center rounded-(--radius-sm) py-2 pr-3 pl-9 outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:text-text-muted data-[highlighted]:bg-surface-page data-[highlighted]:outline-solid data-[highlighted]:outline-(length:--focus-width) data-[highlighted]:-outline-offset-(--focus-width) data-[highlighted]:outline-focus-ring"
    >
      <RadixSelect.ItemIndicator className="absolute left-3 inline-flex">
        <Check className="size-4" aria-hidden />
      </RadixSelect.ItemIndicator>
      <RadixSelect.ItemText>{label}</RadixSelect.ItemText>
    </RadixSelect.Item>
  );
}
