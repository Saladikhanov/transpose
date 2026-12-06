import { describe, expect, it } from 'vitest';
import { canUndo, MAX_UNDO, pushHistory, startHistory, undoHistory } from './history.ts';

describe('history', () => {
  it('starts with the tree on show and nothing to undo', () => {
    const history = startHistory('a');
    expect(history.present).toBe('a');
    expect(canUndo(history)).toBe(false);
    expect(undoHistory(history)).toBe(history);
  });

  it('puts a new tree on show, and Undo goes back one step at a time', () => {
    const third = pushHistory(pushHistory(startHistory('a'), 'b'), 'c');
    expect(third.present).toBe('c');
    expect(canUndo(third)).toBe(true);
    const second = undoHistory(third);
    expect(second.present).toBe('b');
    expect(undoHistory(second).present).toBe('a');
    expect(canUndo(undoHistory(second))).toBe(false);
  });

  it('does not change a history that it was given', () => {
    const start = startHistory('a');
    pushHistory(start, 'b');
    expect(start).toEqual({ past: [], present: 'a' });
  });

  it('keeps at most 50 steps, and drops the oldest', () => {
    let history = startHistory(0);
    for (let step = 1; step <= MAX_UNDO + 5; step += 1) history = pushHistory(history, step);
    expect(history.past).toHaveLength(MAX_UNDO);
    expect(history.past[0]).toBe(5);
  });
});
