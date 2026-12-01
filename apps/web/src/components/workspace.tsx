'use client';

import { useEffect } from 'react';
import { useAnalysis } from '../lib/use-analysis.ts';
import { ReviewView } from './review-view.tsx';
import { UploadView } from './upload-view.tsx';

/** The whole flow on one page: upload, live analysis, plan review, approval. */
export function Workspace() {
  const analysis = useAnalysis();
  const hasWork = analysis.screenshot !== undefined && analysis.phase !== 'approved';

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
      onReset={analysis.reset}
      onApprove={() => void analysis.approve()}
      onSave={analysis.save}
      onRemove={analysis.remove}
      onMove={analysis.move}
      onAdd={analysis.add}
    />
  );
}
