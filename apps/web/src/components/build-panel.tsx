'use client';

import { Button, Inline, Panel, Spinner, Stack, Text } from '@transpose/ds';
import { useState } from 'react';
import type { MapProgress } from '../lib/map-progress.ts';
import type { BuildPhase } from '../lib/use-build.ts';
import type { PreviewWidth } from '../lib/preview-messages.ts';
import type { ScreenIds } from '../lib/api.ts';
import { BuiltScreen } from './built-screen.tsx';
import { PreviewPanel } from './preview-panel.tsx';

/** Props of {@link BuildPanel}. */
export interface BuildPanelProps {
  readonly ids: ScreenIds | undefined;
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
export function BuildPanel({ ids, phase, progress, message, onBuild, onCancel }: BuildPanelProps) {
  const [builds, setBuilds] = useState(0);
  const [width, setWidth] = useState<PreviewWidth>('desktop');
  const building = phase === 'building';
  const build = () => {
    setBuilds(builds + 1);
    onBuild();
  };
  const showPreview = building && progress.tree !== undefined;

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
            <Button variant="primary" onClick={build}>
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
                <Button variant="primary" autoFocus onClick={build}>
                  Try again
                </Button>
              </Inline>
            </Stack>
          </div>
        )}

        {phase === 'built' && progress.fallback && (
          <Inline>
            <Button onClick={build}>Build again</Button>
          </Inline>
        )}

        {showPreview && (
          <PreviewPanel
            tree={progress.tree}
            width={width}
            onWidthChange={setWidth}
            canSelect={false}
            selected={undefined}
            onSelect={() => undefined}
          />
        )}

        {phase === 'built' && (
          <BuiltScreen
            key={builds}
            ids={ids}
            built={progress.tree}
            fallback={progress.fallback}
            width={width}
            onWidthChange={setWidth}
          />
        )}
      </Stack>
    </Panel>
  );
}
