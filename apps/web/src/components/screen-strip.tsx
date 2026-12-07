'use client';

import { Button, Inline, Text } from '@transpose/ds';
import { useEffect, useRef } from 'react';
import type { FlowScreen, Phase } from '../lib/use-flow.ts';

/** Props of {@link ScreenStrip}. */
export interface ScreenStripProps {
  readonly screens: readonly FlowScreen[];
  readonly active: number;
  readonly onSelect: (index: number) => void;
  /** Rises each time the person picks a screen. The strip that is shown then puts the focus on the open screen. */
  readonly focusRequest: number;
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
export function ScreenStrip({ screens, active, onSelect, focusRequest }: ScreenStripProps) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusRequest > 0) current.current?.focus();
  }, [focusRequest]);
  return (
    <nav aria-label="Screens of the flow">
      <Inline gap="2">
        {screens.map((screen, index) => (
          <Button
            key={screen.ids.screenId}
            variant={index === active ? 'secondary' : 'ghost'}
            ref={index === active ? current : undefined}
            aria-current={index === active ? 'true' : undefined}
            aria-label={`Screen ${String(index + 1)}, ${LABELS[screen.phase]}`}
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
