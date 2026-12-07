import { semanticTreeSchema, type SemanticTree } from '@transpose/events';
import { useCallback, useEffect, useRef, useState } from 'react';
import { approvePlan, startAnalyze, uploadScreenshots, type ScreenIds } from './api.ts';
import { isAbort, messageOf } from './errors.ts';
import { addStaged, moveItem, removeItem, type StagedFile } from './flow-files.ts';
import { analyzeInOrder } from './flow-run.ts';
import { applyEvent, emptyProgress, type Progress } from './progress.ts';
import { readEvents } from './read-events.ts';
import { addElement, deleteElement, moveElement, updateElement, type ElementDraft } from './tree-edit.ts';

/** Where one screen is. `queued` is waiting for the screens before it. */
export type Phase = 'queued' | 'analyzing' | 'review' | 'saving' | 'approved' | 'failed' | 'stopped';

/** A chosen screenshot, ready to show. */
export interface Screenshot {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly name: string;
}

/** One screen of the flow: its screenshot, where the server keeps it, and where the person is with it. */
export interface FlowScreen {
  readonly screenshot: Screenshot;
  readonly ids: ScreenIds;
  readonly phase: Phase;
  readonly progress: Progress;
  readonly tree: SemanticTree | undefined;
  readonly message: string | undefined;
}

/** What the person can do with one screen. */
export interface ScreenActions {
  readonly cancel: () => void;
  readonly retry: () => void;
  readonly approve: () => void;
  readonly save: (id: string, draft: ElementDraft) => void;
  readonly remove: (id: string) => void;
  readonly move: (id: string, direction: 'up' | 'down') => void;
  readonly add: (regionId: string, draft: ElementDraft) => void;
}

async function readScreenshot(file: File): Promise<Screenshot> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();
  return { url: URL.createObjectURL(file), width, height, name: file.name };
}

/**
 * All state of a flow from the staging list to approved plans, and the actions on it.
 * Start uploads all files in one request, then analyzes the screens one after another.
 * Each screen has its own phase, progress and error, so a failed or stopped screen does not stop the others.
 */
export function useFlow() {
  const [staged, setStaged] = useState<StagedFile[]>([]);
  const [stageMessage, setStageMessage] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const [screens, setScreens] = useState<FlowScreen[]>([]);
  const [active, setActive] = useState(0);
  const controllers = useRef(new Map<number, AbortController>());
  const stopped = useRef(new Set<number>());
  const urls = useRef<string[]>([]);
  const generation = useRef(0);

  const patch = useCallback((index: number, change: Partial<FlowScreen>) => {
    setScreens((current) =>
      current.map((screen, position) => (position === index ? { ...screen, ...change } : screen)),
    );
  }, []);

  const stopAll = useCallback(() => {
    generation.current += 1;
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    stopped.current.clear();
  }, []);

  useEffect(
    () => () => {
      stopAll();
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [stopAll],
  );

  const analyzeOne = useCallback(
    async (index: number, ids: ScreenIds) => {
      const controller = new AbortController();
      controllers.current.set(index, controller);
      patch(index, { phase: 'analyzing', progress: emptyProgress, tree: undefined, message: undefined });
      let current = emptyProgress;
      try {
        for await (const event of readEvents(await startAnalyze(ids, controller.signal))) {
          current = applyEvent(current, event);
          patch(index, { progress: current });
        }
        if (current.tree !== undefined) patch(index, { tree: current.tree, phase: 'review' });
        else
          patch(index, {
            message: current.error ?? 'The model did not send a plan. Try again.',
            phase: 'failed',
          });
      } catch (error) {
        if (isAbort(error)) patch(index, { phase: 'stopped' });
        else patch(index, { message: messageOf(error), phase: 'failed' });
      } finally {
        if (controllers.current.get(index) === controller) controllers.current.delete(index);
      }
    },
    [patch],
  );

  const start = useCallback(async () => {
    if (staged.length === 0 || uploading) return;
    setUploading(true);
    setStageMessage(undefined);
    const settled = await Promise.allSettled(staged.map((item) => readScreenshot(item.file)));
    const shots = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    if (shots.length !== staged.length) {
      for (const shot of shots) URL.revokeObjectURL(shot.url);
      setStageMessage('The browser could not read one of the images. Remove it and try again.');
      setUploading(false);
      return;
    }
    try {
      const ids = await uploadScreenshots(
        staged.map((item) => item.file),
        new AbortController().signal,
      );
      urls.current.push(...shots.map((shot) => shot.url));
      const run = generation.current;
      setScreens(
        shots.map((screenshot, index) => ({
          screenshot,
          ids: ids[index] as ScreenIds,
          phase: 'queued',
          progress: emptyProgress,
          tree: undefined,
          message: undefined,
        })),
      );
      setActive(0);
      setStaged([]);
      void analyzeInOrder({
        count: ids.length,
        analyze: (index) => analyzeOne(index, ids[index] as ScreenIds),
        skip: (index) => stopped.current.has(index),
        isCurrent: () => generation.current === run,
      });
    } catch (error) {
      for (const shot of shots) URL.revokeObjectURL(shot.url);
      setStageMessage(messageOf(error));
    } finally {
      setUploading(false);
    }
  }, [staged, uploading, analyzeOne]);

  const reset = useCallback(() => {
    stopAll();
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
    setScreens([]);
    setStaged([]);
    setStageMessage(undefined);
    setActive(0);
  }, [stopAll]);

  const editTree = useCallback((index: number, change: (tree: SemanticTree) => SemanticTree) => {
    setScreens((current) =>
      current.map((screen, position) =>
        position === index && screen.tree !== undefined ? { ...screen, tree: change(screen.tree) } : screen,
      ),
    );
  }, []);

  const actionsFor = (index: number): ScreenActions => {
    const screen = screens[index];
    return {
      cancel: () => {
        if (screen?.phase === 'queued') {
          stopped.current.add(index);
          patch(index, { phase: 'stopped' });
        } else controllers.current.get(index)?.abort();
      },
      retry: () => {
        if (screen === undefined) return;
        stopped.current.delete(index);
        void analyzeOne(index, screen.ids);
      },
      approve: () => {
        const parsed = semanticTreeSchema.safeParse(screen?.tree);
        if (screen === undefined || !parsed.success) {
          patch(index, { message: 'The plan has a problem. Check it and try again.' });
          return;
        }
        patch(index, { phase: 'saving', message: undefined });
        approvePlan(screen.ids, parsed.data).then(
          () => {
            patch(index, { phase: 'approved' });
          },
          (error: unknown) => {
            patch(index, { phase: 'review', message: messageOf(error) });
          },
        );
      },
      save: (id, draft) => {
        editTree(index, (tree) => updateElement(tree, id, draft));
      },
      remove: (id) => {
        editTree(index, (tree) => deleteElement(tree, id));
      },
      move: (id, direction) => {
        editTree(index, (tree) => moveElement(tree, id, direction));
      },
      add: (regionId, draft) => {
        editTree(index, (tree) => addElement(tree, regionId, draft));
      },
    };
  };

  return {
    staged,
    stageMessage,
    uploading,
    screens,
    active,
    select: setActive,
    addFiles: (chosen: readonly File[]) => {
      const result = addStaged(staged, chosen);
      setStaged(result.staged);
      setStageMessage(result.message);
    },
    moveStaged: (index: number, direction: 'up' | 'down') => {
      setStaged((current) => moveItem(current, index, direction));
    },
    removeStaged: (index: number) => {
      setStaged((current) => removeItem(current, index));
    },
    start,
    reset,
    actionsFor,
  };
}
