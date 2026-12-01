import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import { usePortalContainer } from '../../provider/AcmeProvider.tsx';
import { focusRing } from '../../shared/focus.ts';

/** Props of {@link Dialog}. `trigger` is one element, for example a `Button`, that opens the dialog. */
export interface DialogProps {
  readonly title: string;
  readonly description?: string;
  readonly trigger?: ReactElement;
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly actions?: ReactNode;
  readonly closeLabel?: string;
  readonly children?: ReactNode;
}

/** Radix warns when a dialog has no description; an explicit `aria-describedby: undefined` says it is on purpose. */
function noDescription(description: string | undefined): { 'aria-describedby'?: undefined } {
  return description === undefined ? { 'aria-describedby': undefined } : {};
}

/**
 * A window above the screen that asks for a decision or a short task.
 * Focus stays inside until it closes. `Esc`, the close button and a click outside close it.
 */
export function Dialog({
  title,
  description,
  trigger,
  actions,
  closeLabel = 'Close',
  children,
  ...state
}: DialogProps) {
  const container = usePortalContainer();
  return (
    <RadixDialog.Root {...state}>
      {trigger !== undefined && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal container={container}>
        <RadixDialog.Overlay className="fixed inset-0 bg-(--dialog-scrim)" />
        <RadixDialog.Content
          {...noDescription(description)}
          className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto overscroll-contain rounded-(--dialog-radius) border border-(color:--dialog-border) bg-surface-raised p-(--dialog-padding) font-body text-text-primary"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <RadixDialog.Title className="font-heading text-heading font-bold text-balance break-words text-text-primary">
                {title}
              </RadixDialog.Title>
              {description !== undefined && (
                <RadixDialog.Description className="font-body text-body break-words text-text-muted">
                  {description}
                </RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close
              aria-label={closeLabel}
              className={`-m-2 inline-flex size-(--size-touch-target) shrink-0 touch-manipulation items-center justify-center rounded-(--radius-md) text-text-primary hover:bg-surface-page ${focusRing}`}
            >
              <X className="size-5" aria-hidden />
            </RadixDialog.Close>
          </div>
          {children}
          {actions !== undefined && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
