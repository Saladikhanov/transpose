'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useBuild } from '../lib/use-build.ts';
import { useFlow, type FlowScreen, type ScreenActions } from '../lib/use-flow.ts';
import { ReviewView } from './review-view.tsx';
import { ScreenStrip } from './screen-strip.tsx';
import { UploadView } from './upload-view.tsx';

interface ScreenPaneProps {
  readonly screen: FlowScreen;
  readonly actions: ScreenActions;
  readonly strip: ReactNode;
  readonly shown: boolean;
  readonly onReset: () => void;
}

/**
 * One screen of the flow. Every screen stays mounted, and the ones that are not shown are hidden, so the Build state
 * and the preview of a screen stay when the person opens another one.
 */
function ScreenPane({ screen, actions, strip, shown, onReset }: ScreenPaneProps) {
  const build = useBuild(screen.ids);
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
          onBuild: () => void build.start(),
          onCancel: build.cancel,
        }}
        onReset={() => {
          build.reset();
          onReset();
        }}
        onApprove={actions.approve}
        onSave={actions.save}
        onRemove={actions.remove}
        onMove={actions.move}
        onAdd={actions.add}
      />
    </div>
  );
}

/** The whole flow on one page: choose and order the screenshots, live analysis of each, plan review, approval. */
export function Workspace() {
  const flow = useFlow();
  const [focusRequest, setFocusRequest] = useState(0);
  const hasWork = flow.screens.some((screen) => screen.phase !== 'approved');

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
  const stripFor = (shown: boolean) =>
    flow.screens.length > 1 ? (
      <ScreenStrip
        screens={flow.screens}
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
          strip={stripFor(index === flow.active)}
          shown={index === flow.active}
          onReset={flow.reset}
        />
      ))}
    </>
  );
}
