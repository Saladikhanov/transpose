'use client';

import { Button, Heading, Inline, Panel, Spinner, Stack, Text } from '@transpose/ds';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { MapProgress } from '../lib/map-progress.ts';
import type { PreviewWidth } from '../lib/preview-messages.ts';
import type { BuildPhase } from '../lib/use-build.ts';
import { PreviewFrame } from './preview-frame.tsx';

const ProblemsBadge = dynamic(() => import('./problems-badge.tsx').then((module) => module.ProblemsBadge), {
  ssr: false,
});

const WIDTHS: readonly { readonly id: PreviewWidth; readonly label: string }[] = [
  { id: 'phone', label: 'Phone' },
  { id: 'tablet', label: 'Tablet' },
  { id: 'desktop', label: 'Desktop' },
];

/** Props of {@link BuildPanel}. */
export interface BuildPanelProps {
  readonly phase: BuildPhase;
  readonly progress: MapProgress;
  readonly message: string | undefined;
  readonly onBuild: () => void;
  readonly onCancel: () => void;
}

/**
 * The screen in Acme DS: the Build button, what the model does, and the preview.
 * The preview shows while the model builds and after a build that ended. After a stop or an error it is hidden,
 * so an unfinished screen is never shown as a result. A button that starts or ends a step gives its focus to the next one.
 */
export function BuildPanel({ phase, progress, message, onBuild, onCancel }: BuildPanelProps) {
  const [width, setWidth] = useState<PreviewWidth>('desktop');
  const building = phase === 'building';
  const showPreview = (building || phase === 'built') && progress.tree !== undefined;

  return (
    <Panel title="Screen in Acme DS" headingLevel={2}>
      <Stack gap="4">
        <div aria-live="polite">
          {building && <Text tone="muted">{progress.note ?? 'Starting…'}</Text>}
          {phase === 'built' && (
            <div tabIndex={-1} autoFocus>
              <Text tone="muted">Done. This is your screen in Acme DS.</Text>
            </div>
          )}
        </div>

        {phase === 'idle' && (
          <Inline gap="3">
            <Button variant="primary" onClick={onBuild}>
              Build screen
            </Button>
            <Text tone="muted">The model builds your approved plan with Acme DS components.</Text>
          </Inline>
        )}

        {building && (
          <Inline gap="3" justify="between">
            <Spinner label="Building" />
            <Button autoFocus onClick={onCancel}>
              Cancel
            </Button>
          </Inline>
        )}

        {(phase === 'failed' || phase === 'stopped') && (
          <div role="alert">
            <Stack gap="3">
              <Text tone={phase === 'stopped' ? 'muted' : 'danger'}>
                {phase === 'stopped' ? 'Stopped. Nothing was saved.' : message}
              </Text>
              <Inline>
                <Button variant="primary" autoFocus onClick={onBuild}>
                  Try again
                </Button>
              </Inline>
            </Stack>
          </div>
        )}

        {phase === 'built' && progress.fallback && (
          <div role="alert">
            <Stack gap="2">
              <Inline gap="2">
                <ProblemsBadge tree={progress.tree} />
                <Text tone="danger">
                  Some parts do not match the design system. They show as placeholders.
                </Text>
              </Inline>
              <Inline>
                <Button onClick={onBuild}>Build again</Button>
              </Inline>
            </Stack>
          </div>
        )}

        {showPreview && (
          <Stack gap="2">
            <Heading level={3} size="heading">
              Preview
            </Heading>
            <Inline gap="2" as="div">
              {WIDTHS.map((item) => (
                <Button
                  key={item.id}
                  variant={width === item.id ? 'secondary' : 'ghost'}
                  aria-pressed={width === item.id}
                  onClick={() => {
                    setWidth(item.id);
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </Inline>
            <PreviewFrame tree={progress.tree} width={width} />
          </Stack>
        )}
      </Stack>
    </Panel>
  );
}
