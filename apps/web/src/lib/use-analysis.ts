import { semanticTreeSchema, type SemanticTree } from '@transpose/events';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, approvePlan, checkFile, startAnalyze, uploadScreenshot, type ScreenIds } from './api.ts';
import { applyEvent, emptyProgress, type Progress } from './progress.ts';
import { readEvents, StreamError } from './read-events.ts';
import { addElement, deleteElement, moveElement, updateElement, type ElementDraft } from './tree-edit.ts';

/** Where the person is in the flow. */
export type Phase =
  'idle' | 'uploading' | 'analyzing' | 'review' | 'saving' | 'approved' | 'failed' | 'stopped';

/** The chosen screenshot, ready to show. */
export interface Screenshot {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly name: string;
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function messageOf(error: unknown): string {
  if (error instanceof ApiError || error instanceof StreamError) return error.message;
  return 'The server is not reachable. Check your connection and try again.';
}

async function readScreenshot(file: File): Promise<Screenshot> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();
  return { url: URL.createObjectURL(file), width, height, name: file.name };
}

/** All state of the flow from upload to an approved plan, and the actions on it. */
export function useAnalysis() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [screenshot, setScreenshot] = useState<Screenshot | undefined>();
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [tree, setTree] = useState<SemanticTree | undefined>();
  const [message, setMessage] = useState<string | undefined>();
  const file = useRef<File | undefined>(undefined);
  const ids = useRef<ScreenIds | undefined>(undefined);
  const abort = useRef<AbortController | undefined>(undefined);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const url = screenshot?.url;
    return () => {
      if (url !== undefined) URL.revokeObjectURL(url);
    };
  }, [screenshot?.url]);

  const analyze = useCallback(async (screen: ScreenIds, signal: AbortSignal) => {
    setPhase('analyzing');
    let current = emptyProgress;
    setProgress(current);
    for await (const event of readEvents(await startAnalyze(screen, signal))) {
      current = applyEvent(current, event);
      setProgress(current);
    }
    if (current.tree !== undefined) {
      setTree(current.tree);
      setPhase('review');
    } else {
      setMessage(current.error ?? 'The model did not send a plan. Try again.');
      setPhase('failed');
    }
  }, []);

  const run = useCallback(
    async (chosen: File) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setMessage(undefined);
      setTree(undefined);
      try {
        if (ids.current === undefined) {
          setPhase('uploading');
          ids.current = await uploadScreenshot(chosen, controller.signal);
        }
        await analyze(ids.current, controller.signal);
      } catch (error) {
        if (isAbort(error)) setPhase('stopped');
        else {
          setMessage(messageOf(error));
          setPhase('failed');
        }
      }
    },
    [analyze],
  );

  const choose = useCallback(
    async (chosen: File) => {
      const problem = checkFile(chosen);
      if (problem !== undefined) {
        setMessage(problem);
        return;
      }
      try {
        setScreenshot(await readScreenshot(chosen));
      } catch {
        setMessage('The browser could not read this image. Choose another one.');
        return;
      }
      file.current = chosen;
      ids.current = undefined;
      await run(chosen);
    },
    [run],
  );

  const retry = useCallback(async () => {
    if (file.current !== undefined) await run(file.current);
  }, [run]);

  const cancel = useCallback(() => abort.current?.abort(), []);

  const reset = useCallback(() => {
    abort.current?.abort();
    file.current = undefined;
    ids.current = undefined;
    setScreenshot(undefined);
    setProgress(emptyProgress);
    setTree(undefined);
    setMessage(undefined);
    setPhase('idle');
  }, []);

  const approve = useCallback(async () => {
    const parsed = semanticTreeSchema.safeParse(tree);
    if (!parsed.success || ids.current === undefined) {
      setMessage('The plan has a problem. Check it and try again.');
      return;
    }
    setPhase('saving');
    setMessage(undefined);
    try {
      await approvePlan(ids.current, parsed.data);
      setPhase('approved');
    } catch (error) {
      setMessage(messageOf(error));
      setPhase('review');
    }
  }, [tree]);

  const edit = useCallback((change: (current: SemanticTree) => SemanticTree) => {
    setTree((current) => (current === undefined ? current : change(current)));
  }, []);

  return {
    phase,
    screenshot,
    progress,
    tree,
    message,
    choose,
    retry,
    cancel,
    reset,
    approve,
    save: (id: string, draft: ElementDraft) => {
      edit((current) => updateElement(current, id, draft));
    },
    remove: (id: string) => {
      edit((current) => deleteElement(current, id));
    },
    move: (id: string, direction: 'up' | 'down') => {
      edit((current) => moveElement(current, id, direction));
    },
    add: (regionId: string, draft: ElementDraft) => {
      edit((current) => addElement(current, regionId, draft));
    },
  };
}
