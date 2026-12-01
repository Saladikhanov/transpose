import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';

const centered = cva('mx-auto flex w-full min-w-0 flex-col gap-6', {
  variants: { width: { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-xl' } },
  defaultVariants: { width: 'sm' },
});

/** Props of {@link Centered}. */
export interface CenteredProps {
  readonly width?: 'sm' | 'md' | 'lg';
  readonly children: ReactNode;
}

/** A page with one column in the middle of the screen. Use it for sign-in, onboarding and short forms. */
export function Centered({ width, children }: CenteredProps) {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center bg-surface-page px-4 py-12">
      <div className={centered({ width })}>{children}</div>
    </main>
  );
}
