import type { ReactNode } from 'react';
import { Heading } from '../../atoms/Heading/Heading.tsx';
import { Text } from '../../atoms/Text/Text.tsx';

/** Props of {@link Panel}. `actions` show at the end of the header, for example a `Button`. */
export interface PanelProps {
  readonly title?: string;
  readonly description?: string;
  readonly headingLevel?: 2 | 3 | 4;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** A self-contained section block on a raised surface. */
export function Panel({ title, description, headingLevel = 2, actions, children }: PanelProps) {
  const hasHeader = title !== undefined || actions !== undefined;
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-(--panel-radius) border border-(color:--panel-border) bg-surface-raised p-(--panel-padding)">
      {hasHeader && (
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            {title !== undefined && <Heading level={headingLevel}>{title}</Heading>}
            {description !== undefined && (
              <Text size="caption" tone="muted">
                {description}
              </Text>
            )}
          </div>
          {actions !== undefined && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
