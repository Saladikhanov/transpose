import { patchScopeErrors } from '@transpose/manifest';
import { useCallback, useEffect, useRef, useState } from 'react';
import { startEdit, type ScreenIds } from './api.ts';
import { applyEditEvent, emptyEditProgress, type EditProgress } from './edit-progress.ts';
import { isAbort, messageOf } from './errors.ts';
import { readEvents } from './read-events.ts';

const WRONG_SCREEN = 'The server sent a change for another screen. Try again.';
const OUTSIDE = 'The server sent a change outside the selected element. Try again.';

/** Where the person is in one chat edit. */
export type EditPhase = 'idle' | 'asking' | 'proposed' | 'failed' | 'stopped';

/** The state of one chat edit: the question to the model and the patch it proposes. Nothing here changes the screen. */
export function useEdit(ids: ScreenIds | undefined) {
  const [phase, setPhase] = useState<EditPhase>('idle');
  const [progress, setProgress] = useState<EditProgress>(emptyEditProgress);
  const [message, setMessage] = useState<string | undefined>();
  const abort = useRef<AbortController | undefined>(undefined);

  useEffect(() => () => abort.current?.abort(), []);

  const ask = useCallback(
    async (path: string, instruction: string) => {
      if (ids === undefined) return;
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      const isCurrent = () => abort.current === controller;
      setPhase('asking');
      setMessage(undefined);
      let current = emptyEditProgress;
      setProgress(current);
      try {
        for await (const event of readEvents(await startEdit(ids, path, instruction, controller.signal))) {
          if (!isCurrent()) return;
          const own = event.type !== 'patch.proposed' || event.screenId === ids.screenId;
          current = own
            ? applyEditEvent(current, event)
            : { ...current, error: WRONG_SCREEN, finished: true };
          setProgress(current);
        }
        if (!isCurrent()) return;
        const proposal = current.proposal;
        if (proposal !== undefined && patchScopeErrors(proposal.patch, path).length === 0)
          setPhase('proposed');
        else {
          setMessage(
            proposal === undefined
              ? (current.error ?? 'The model did not propose a change. Try again.')
              : OUTSIDE,
          );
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
    },
    [ids],
  );

  const cancel = useCallback(() => abort.current?.abort(), []);

  const reset = useCallback(() => {
    abort.current?.abort();
    abort.current = undefined;
    setPhase('idle');
    setProgress(emptyEditProgress);
    setMessage(undefined);
  }, []);

  return { phase, progress, message, ask, cancel, reset };
}
