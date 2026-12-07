import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { startMap, type ScreenIds } from './api.ts';
import { isAbort, messageOf } from './errors.ts';
import { applyMapEvent, emptyMapProgress, type MapProgress } from './map-progress.ts';
import { readEvents } from './read-events.ts';
import { RunQueue } from './run-queue.ts';

/** Where one screen is in Build. `queued` is waiting for the screens before it. */
export type BuildPhase = 'idle' | 'queued' | 'building' | 'built' | 'failed' | 'stopped';

/** The state of Map for one screen. `run` counts the builds of this screen, so a new build starts a clean built screen. */
export interface BuildState {
  readonly phase: BuildPhase;
  readonly progress: MapProgress;
  readonly message: string | undefined;
  readonly run: number;
}

const IDLE: BuildState = { phase: 'idle', progress: emptyMapProgress, message: undefined, run: 0 };

/**
 * Build for every screen of the flow. One click queues all approved screens that are not built yet, and Map runs for
 * one screen at a time (decision `flow-runs-one-screen-at-a-time`). A screen that fails or is stopped does not stop the next.
 * `ids` are the screens of the flow, in order. `buildAll` queues the screens that it is given and that are idle;
 * `buildAgain` queues one screen after a failure, a stop or a finished build.
 */
export function useBuilds(ids: readonly ScreenIds[]) {
  const [states, setStates] = useState<Record<number, BuildState>>({});
  const screenIds = useRef(ids);
  const controllers = useRef(new Map<number, AbortController>());

  useEffect(() => {
    screenIds.current = ids;
  }, [ids]);

  const patch = useCallback((index: number, change: Partial<BuildState>) => {
    setStates((current) => ({ ...current, [index]: { ...(current[index] ?? IDLE), ...change } }));
  }, []);

  const buildOne = useCallback(
    async (index: number) => {
      const target = screenIds.current[index];
      if (target === undefined) return;
      const controller = new AbortController();
      controllers.current.set(index, controller);
      const isCurrent = () => controllers.current.get(index) === controller;
      let current = emptyMapProgress;
      setStates((all) => ({
        ...all,
        [index]: {
          phase: 'building',
          progress: current,
          message: undefined,
          run: (all[index]?.run ?? 0) + 1,
        },
      }));
      try {
        for await (const event of readEvents(await startMap(target, controller.signal))) {
          if (!isCurrent()) return;
          current = applyMapEvent(current, event);
          patch(index, { progress: current });
        }
        if (!isCurrent()) return;
        if (current.final) patch(index, { phase: 'built' });
        else
          patch(index, {
            message: current.error ?? 'The model did not send a screen. Try again.',
            phase: 'failed',
          });
      } catch (error) {
        if (!isCurrent()) return;
        if (isAbort(error)) patch(index, { phase: 'stopped' });
        else patch(index, { message: messageOf(error), phase: 'failed' });
      } finally {
        if (controllers.current.get(index) === controller) controllers.current.delete(index);
      }
    },
    [patch],
  );

  const queue = useMemo(() => new RunQueue(buildOne), [buildOne]);

  const stopAll = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    queue.clear();
  }, [queue]);

  useEffect(() => stopAll, [stopAll]);

  const enqueue = useCallback(
    (index: number) => {
      patch(index, { phase: 'queued', message: undefined });
      queue.add(index);
    },
    [patch, queue],
  );

  return {
    states,
    stateOf: (index: number): BuildState => states[index] ?? IDLE,
    buildAll: (indexes: readonly number[]) => {
      for (const index of indexes) if ((states[index] ?? IDLE).phase === 'idle') enqueue(index);
    },
    buildAgain: enqueue,
    cancel: (index: number) => {
      if ((states[index] ?? IDLE).phase === 'queued' && queue.remove(index))
        patch(index, { phase: 'stopped' });
      else controllers.current.get(index)?.abort();
    },
    reset: () => {
      stopAll();
      setStates({});
    },
  };
}
