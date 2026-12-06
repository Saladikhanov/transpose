import { applyPatch, type Patch } from '@transpose/manifest';
import { useCallback, useState } from 'react';
import { ApiError, saveComponentTree, type ScreenIds } from './api.ts';
import { messageOf } from './errors.ts';
import { canUndo, pushHistory, startHistory, undoHistory } from './history.ts';

const UNDO_REFUSED =
  'Undo stops here. The earlier version has problems, and the server does not save a screen with problems.';

/**
 * The tree on show for one built screen, and the steps of Undo. The tree on show is always the tree that the server saved:
 * Apply and Undo send the tree to the server first, and put it on show only when the server saved it (decision
 * `undo-in-the-browser`). Each returns whether the step happened. The steps are kept in memory.
 */
export function useTreeHistory(ids: ScreenIds | undefined, built: unknown) {
  const [history, setHistory] = useState(() => startHistory(built));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | undefined>();

  const apply = useCallback(
    async (patch: Patch): Promise<boolean> => {
      const next = applyPatch(history.present, patch);
      if (ids === undefined || !next.ok) {
        setMessage(next.ok ? 'There is no screen to change.' : `The change cannot be applied: ${next.error}`);
        return false;
      }
      setSaving(true);
      setMessage(undefined);
      try {
        await saveComponentTree(ids, next.tree);
        setHistory((current) => pushHistory(current, next.tree));
        return true;
      } catch (error) {
        setMessage(messageOf(error));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [history.present, ids],
  );

  const undo = useCallback(async (): Promise<boolean> => {
    const previous = undoHistory(history);
    if (ids === undefined || previous === history) return false;
    setSaving(true);
    setMessage(undefined);
    try {
      await saveComponentTree(ids, previous.present);
      setHistory(previous);
      return true;
    } catch (error) {
      setMessage(error instanceof ApiError && error.status === 400 ? UNDO_REFUSED : messageOf(error));
      return false;
    } finally {
      setSaving(false);
    }
  }, [history, ids]);

  const clearMessage = useCallback(() => {
    setMessage(undefined);
  }, []);

  return { tree: history.present, canUndo: canUndo(history), saving, message, apply, undo, clearMessage };
}
