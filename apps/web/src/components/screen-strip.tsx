'use client';

import { Button, Inline, Text } from '@transpose/ds';
import type { FlowScreen, Phase } from '../lib/use-flow.ts';

/** Props of {@link ScreenStrip}. */
export interface ScreenStripProps {
  readonly screens: readonly FlowScreen[];
  readonly active: number;
  readonly onSelect: (index: number) => void;
}

const LABELS: Record<Phase, string> = {
  queued: 'Waiting',
  analyzing: 'Reading…',
  review: 'Ready to review',
  saving: 'Saving…',
  approved: 'Approved',
  failed: 'Failed',
  stopped: 'Stopped',
};

/**
 * The screens of the flow in order, each with its own state. A failed or stopped screen shows in the strip, so a
 * problem is never behind another tab. The person can open any screen at any time, also while others are read.
 */
export function ScreenStrip({ screens, active, onSelect }: ScreenStripProps) {
  return (
    <nav aria-label="Screens of the flow">
      <Inline gap="2">
        {screens.map((screen, index) => (
          <Button
            key={screen.ids.screenId}
            variant={index === active ? 'secondary' : 'ghost'}
            aria-current={index === active ? 'true' : undefined}
            onClick={() => {
              onSelect(index);
            }}
          >
            {`Screen ${String(index + 1)}`}
            <Text as="span" size="caption" tone={screen.phase === 'failed' ? 'danger' : 'muted'}>
              {LABELS[screen.phase]}
            </Text>
          </Button>
        ))}
      </Inline>
    </nav>
  );
}
