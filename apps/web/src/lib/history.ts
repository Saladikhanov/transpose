/** The most steps that Undo can go back. */
export const MAX_UNDO = 50;

/** The trees of one screen: the one on show, and the ones before it, oldest first. */
export interface History {
  readonly past: readonly unknown[];
  readonly present: unknown;
}

/** A history with no earlier tree. */
export const startHistory = (tree: unknown): History => ({ past: [], present: tree });

/** Puts a new tree on show. The tree that was on show becomes the last step of Undo. */
export function pushHistory(history: History, next: unknown): History {
  return { past: [...history.past, history.present].slice(-MAX_UNDO), present: next };
}

/** Goes back one step. With no earlier tree it changes nothing. */
export function undoHistory(history: History): History {
  const previous = history.past.at(-1);
  return history.past.length === 0 ? history : { past: history.past.slice(0, -1), present: previous };
}

/** True when Undo has a step to go back to. */
export const canUndo = (history: History): boolean => history.past.length > 0;
