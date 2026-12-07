import { checkFile } from './api.ts';

/** The most screenshots in one flow. The API refuses more. */
export const MAX_SCREENSHOTS = 5;

/** A chosen file in the staging list. `key` stays the same when the file moves. */
export interface StagedFile {
  readonly key: string;
  readonly file: File;
}

/**
 * Adds chosen files to the staging list, in the order that they were chosen. A file that is not an image, or is too large,
 * is left out. Files over the limit of 5 are left out. `message` says what was left out and why, so nothing is dropped in silence.
 */
export function addStaged(
  current: readonly StagedFile[],
  chosen: readonly File[],
): { staged: StagedFile[]; message: string | undefined } {
  const staged = [...current];
  let message: string | undefined;
  for (const file of chosen) {
    const problem = checkFile(file);
    if (problem !== undefined) {
      message ??= `${file.name}: ${problem}`;
    } else if (staged.length >= MAX_SCREENSHOTS) {
      message ??= `A flow has at most ${String(MAX_SCREENSHOTS)} screenshots. ${file.name} was not added.`;
    } else {
      staged.push({ key: crypto.randomUUID(), file });
    }
  }
  return { staged, message };
}

/** Moves one item one place up or down. An item at the end of the list stays. */
export function moveItem<T>(list: readonly T[], index: number, direction: 'up' | 'down'): T[] {
  const target = direction === 'up' ? index - 1 : index + 1;
  const item = list[index];
  const other = list[target];
  if (item === undefined || other === undefined) return [...list];
  const next = [...list];
  next[index] = other;
  next[target] = item;
  return next;
}

/** Removes one item. */
export function removeItem<T>(list: readonly T[], index: number): T[] {
  return list.filter((_, position) => position !== index);
}
