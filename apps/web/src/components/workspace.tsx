'use client';

import { useEffect } from 'react';
import { useAnalysis } from '../lib/use-analysis.ts';
import { useBuild } from '../lib/use-build.ts';
import { ReviewView } from './review-view.tsx';
import { UploadView } from './upload-view.tsx';

/** The whole flow on one page: upload, live analysis, plan review, approval. */
export function Workspace() {
  const analysis = useAnalysis();
  const build = useBuild(analysis.ids);
  const hasWork =
    analysis.screenshot !== undefined && (analysis.phase !== 'approved' || build.phase === 'building');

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

  if (analysis.screenshot === undefined) {
    return <UploadView error={analysis.message} onChoose={(file) => void analysis.choose(file)} />;
  }
  return (
    <ReviewView
      phase={analysis.phase}
      screenshot={analysis.screenshot}
      progress={analysis.progress}
      tree={analysis.tree}
      message={analysis.message}
      onCancel={analysis.cancel}
      onRetry={() => void analysis.retry()}
      build={{
        ids: analysis.ids,
        phase: build.phase,
        progress: build.progress,
        message: build.message,
        onBuild: () => void build.start(),
        onCancel: build.cancel,
      }}
      onReset={() => {
        build.reset();
        analysis.reset();
      }}
      onApprove={() => void analysis.approve()}
      onSave={analysis.save}
      onRemove={analysis.remove}
      onMove={analysis.move}
      onAdd={analysis.add}
    />
  );
}
