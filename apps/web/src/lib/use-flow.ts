import { semanticTreeSchema, type SemanticTree } from '@transpose/events';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { approvePlan, startAnalyze, uploadScreenshots, type ScreenIds } from './api.ts';
import { isAbort, messageOf } from './errors.ts';
import { addStaged, moveItem, removeItem, type StagedFile } from './flow-files.ts';
import { applyEvent, emptyProgress, type Progress } from './progress.ts';
import { readEvents } from './read-events.ts';
import { RunQueue } from './run-queue.ts';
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
  const screenIds = useRef<ScreenIds[]>([]);
  const upload = useRef<AbortController | undefined>(undefined);
  const urls = useRef<string[]>([]);
  const generation = useRef(0);

  const patch = useCallback((index: number, change: Partial<FlowScreen>) => {
    setScreens((current) =>
      current.map((screen, position) => (position === index ? { ...screen, ...change } : screen)),
    );
  }, []);

  const analyzeOne = useCallback(
    async (index: number) => {
      const ids = screenIds.current[index];
      if (ids === undefined) return;
      const controller = new AbortController();
      controllers.current.set(index, controller);
      const isCurrent = () => controllers.current.get(index) === controller;
      patch(index, { phase: 'analyzing', progress: emptyProgress, tree: undefined, message: undefined });
      let current = emptyProgress;
      try {
        for await (const event of readEvents(await startAnalyze(ids, controller.signal))) {
          if (!isCurrent()) return;
          current = applyEvent(current, event);
          patch(index, { progress: current });
        }
        if (!isCurrent()) return;
        if (current.tree !== undefined) patch(index, { tree: current.tree, phase: 'review' });
        else
          patch(index, {
            message: current.error ?? 'The model did not send a plan. Try again.',
            phase: 'failed',
          });
      } catch (error) {
        if (!isCurrent()) return;
        if (isAbort(error)) patch(index, { phase: 'stopped' });
        else patch(index, { message: messageOf(error), phase: 'failed' });
      } finally {
        if (isCurrent()) controllers.current.delete(index);
      }
    },
    [patch],
  );

  const queue = useMemo(() => new RunQueue(analyzeOne), [analyzeOne]);

  const stopAll = useCallback(() => {
    generation.current += 1;
    upload.current?.abort();
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    queue.clear();
  }, [queue]);

  useEffect(
    () => () => {
      stopAll();
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [stopAll],
  );

  const start = useCallback(async () => {
    if (staged.length === 0 || uploading) return;
    const run = generation.current;
    const controller = new AbortController();
    upload.current = controller;
    setUploading(true);
    setStageMessage(undefined);
    const settled = await Promise.allSettled(staged.map((item) => readScreenshot(item.file)));
    const shots = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    const discard = () => {
      for (const shot of shots) URL.revokeObjectURL(shot.url);
    };
    if (shots.length !== staged.length) {
      discard();
      setStageMessage('The browser could not read one of the images. Remove it and try again.');
      setUploading(false);
      return;
    }
    try {
      const ids = await uploadScreenshots(
        staged.map((item) => item.file),
        controller.signal,
      );
      if (generation.current !== run) {
        discard();
        return;
      }
      screenIds.current = ids;
      urls.current.push(...shots.map((shot) => shot.url));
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
      ids.forEach((_, index) => {
        queue.add(index);
      });
    } catch (error) {
      discard();
      if (!isAbort(error)) setStageMessage(messageOf(error));
    } finally {
      setUploading(false);
    }
  }, [staged, uploading, queue]);

  const reset = useCallback(() => {
    stopAll();
    screenIds.current = [];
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
        if (screen?.phase === 'queued' && queue.remove(index)) patch(index, { phase: 'stopped' });
        else controllers.current.get(index)?.abort();
      },
      retry: () => {
        patch(index, { phase: 'queued', message: undefined });
        queue.add(index);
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
      setStageMessage(undefined);
      setStaged((current) => moveItem(current, index, direction));
    },
    removeStaged: (index: number) => {
      setStageMessage(undefined);
      setStaged((current) => removeItem(current, index));
    },
    start,
    reset,
    actionsFor,
  };
}
