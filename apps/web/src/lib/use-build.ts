import { useCallback, useEffect, useRef, useState } from 'react';
import { startMap, type ScreenIds } from './api.ts';
import { isAbort, messageOf } from './errors.ts';
import { applyMapEvent, emptyMapProgress, type MapProgress } from './map-progress.ts';
import { readEvents } from './read-events.ts';

/** Where the person is in Build. */
export type BuildPhase = 'idle' | 'building' | 'built' | 'failed' | 'stopped';

/** The state of Map for one screen, and the actions on it. */
export function useBuild(ids: ScreenIds | undefined) {
  const [phase, setPhase] = useState<BuildPhase>('idle');
  const [progress, setProgress] = useState<MapProgress>(emptyMapProgress);
  const [message, setMessage] = useState<string | undefined>();
  const abort = useRef<AbortController | undefined>(undefined);

  useEffect(() => () => abort.current?.abort(), []);

  const start = useCallback(async () => {
    if (ids === undefined) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase('building');
    setMessage(undefined);
    let current = emptyMapProgress;
    setProgress(current);
    const isCurrent = () => abort.current === controller;
    try {
      for await (const event of readEvents(await startMap(ids, controller.signal))) {
        if (!isCurrent()) return;
        current = applyMapEvent(current, event);
        setProgress(current);
      }
      if (!isCurrent()) return;
      if (current.final) setPhase('built');
      else {
        setMessage(current.error ?? 'The model did not send a screen. Try again.');
        setPhase('failed');
      }
    } catch (error) {
      if (!isCurrent()) return;
      if (isAbort(error)) setPhase('stopped');
      else {
        setMessage(messageOf(error));
        setPhase('failed');
      }
    }
  }, [ids]);

  const cancel = useCallback(() => abort.current?.abort(), []);

  const reset = useCallback(() => {
    abort.current?.abort();
    abort.current = undefined;
    setPhase('idle');
    setProgress(emptyMapProgress);
    setMessage(undefined);
  }, []);

  return { phase, progress, message, start, cancel, reset };
}
