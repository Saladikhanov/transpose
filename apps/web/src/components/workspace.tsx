'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useBuilds, type BuildState } from '../lib/use-builds.ts';
import { useFlow, type FlowScreen, type ScreenActions } from '../lib/use-flow.ts';
import { ReviewView } from './review-view.tsx';
import { ScreenStrip } from './screen-strip.tsx';
import { UploadView } from './upload-view.tsx';

interface ScreenPaneProps {
  readonly screen: FlowScreen;
  readonly actions: ScreenActions;
  readonly build: BuildState;
  readonly buildLabel: string;
  readonly strip: ReactNode;
  readonly shown: boolean;
  readonly onBuild: () => void;
  readonly onBuildAgain: () => void;
  readonly onCancelBuild: () => void;
  readonly onReset: () => void;
}

/**
 * One screen of the flow. Every screen stays mounted, and the ones that are not shown are hidden, so the preview
 * of a screen stays when the person opens another one.
 */
function ScreenPane({ screen, actions, build, buildLabel, strip, shown, ...handlers }: ScreenPaneProps) {
  return (
    <div hidden={!shown}>
      <ReviewView
        phase={screen.phase}
        screenshot={screen.screenshot}
        progress={screen.progress}
        tree={screen.tree}
        message={screen.message}
        strip={strip}
        onCancel={actions.cancel}
        onRetry={actions.retry}
        build={{
          ids: screen.ids,
          phase: build.phase,
          progress: build.progress,
          message: build.message,
          buildLabel,
          run: build.run,
          onBuild: handlers.onBuild,
          onRetry: handlers.onBuildAgain,
          onCancel: handlers.onCancelBuild,
        }}
        onReset={handlers.onReset}
        onApprove={actions.approve}
        onSave={actions.save}
        onRemove={actions.remove}
        onMove={actions.move}
        onAdd={actions.add}
      />
    </div>
  );
}

function buildLabelFor(total: number, waiting: number): string {
  if (total === 1) return 'Build screen';
  return `Build ${String(waiting)} approved ${waiting === 1 ? 'screen' : 'screens'}`;
}

/** The whole flow on one page: choose and order the screenshots, live analysis of each, plan review, approval, Build. */
export function Workspace() {
  const flow = useFlow();
  const ids = useMemo(() => flow.screens.map((screen) => screen.ids), [flow.screens]);
  const builds = useBuilds(ids);
  const [focusRequest, setFocusRequest] = useState(0);
  const hasWork =
    flow.screens.some((screen) => screen.phase !== 'approved') ||
    flow.screens.some((_, index) => ['queued', 'building'].includes(builds.stateOf(index).phase));

  useEffect(() => {
    if (!hasWork) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [hasWork]);

  if (flow.screens.length === 0) {
    return (
      <UploadView
        staged={flow.staged}
        message={flow.stageMessage}
        uploading={flow.uploading}
        onAdd={flow.addFiles}
        onMove={flow.moveStaged}
        onRemove={flow.removeStaged}
        onStart={() => void flow.start()}
      />
    );
  }
  const toBuild = flow.screens.flatMap((screen, index) =>
    screen.phase === 'approved' && builds.stateOf(index).phase === 'idle' ? [index] : [],
  );
  const buildLabel = buildLabelFor(flow.screens.length, toBuild.length);
  const reset = () => {
    builds.reset();
    flow.reset();
  };
  const stripFor = (shown: boolean) =>
    flow.screens.length > 1 ? (
      <ScreenStrip
        screens={flow.screens}
        builds={flow.screens.map((_, index) => builds.stateOf(index).phase)}
        active={flow.active}
        focusRequest={shown ? focusRequest : 0}
        onSelect={(index) => {
          setFocusRequest((count) => count + 1);
          flow.select(index);
        }}
      />
    ) : undefined;
  return (
    <>
      {flow.screens.map((screen, index) => (
        <ScreenPane
          key={screen.ids.screenId}
          screen={screen}
          actions={flow.actionsFor(index)}
          build={builds.stateOf(index)}
          buildLabel={buildLabel}
          strip={stripFor(index === flow.active)}
          shown={index === flow.active}
          onBuild={() => {
            builds.buildAll(toBuild);
          }}
          onBuildAgain={() => {
            builds.buildAgain(index);
          }}
          onCancelBuild={() => {
            builds.cancel(index);
          }}
          onReset={reset}
        />
      ))}
    </>
  );
}
