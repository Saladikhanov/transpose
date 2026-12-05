import { applyPatch, type Patch } from '@transpose/manifest';
import { useCallback, useState } from 'react';
import { ApiError, saveComponentTree, type ScreenIds } from './api.ts';
import { messageOf } from './errors.ts';
import { canUndo, pushHistory, startHistory, undoHistory } from './history.ts';

const NOT_SAVED =
  'This earlier version has problems that the server does not save. It is shown here only, and the saved screen is the one before.';

/**
 * The tree on show for one built screen, and the steps of Undo. Apply sends the new tree to the server first, and puts
 * it on show only when the server saved it. Undo does the same for the earlier tree. The steps are kept in memory.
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

  const undo = useCallback(async (): Promise<void> => {
    const previous = undoHistory(history);
    if (ids === undefined || previous === history) return;
    setSaving(true);
    setMessage(undefined);
    try {
      await saveComponentTree(ids, previous.present);
      setHistory(previous);
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) {
        setHistory(previous);
        setMessage(NOT_SAVED);
      } else {
        setMessage(messageOf(error));
      }
    } finally {
      setSaving(false);
    }
  }, [history, ids]);

  return { tree: history.present, canUndo: canUndo(history), saving, message, apply, undo };
}
