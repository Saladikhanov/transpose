import type { ReactNode } from 'react';

/** Props of {@link Split}. `media` is the reference, for example a screenshot; `children` is the work on it. */
export interface SplitProps {
  readonly media: ReactNode;
  readonly children: ReactNode;
}

/**
 * A page with a reference beside the work on it. From 1024 px wide, `media` stays in view while the work scrolls.
 * On narrow screens `media` comes first, above the work.
 */
export function Split({ media, children }: SplitProps) {
  return (
    <main className="min-h-dvh w-full bg-surface-page px-4 py-8 lg:px-8">
      <div className="mx-auto grid w-full max-w-6xl min-w-0 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="min-w-0 lg:sticky lg:top-8">{media}</div>
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
      </div>
    </main>
  );
}
