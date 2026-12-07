import { describe, expect, it } from 'vitest';
import { addStaged, moveItem, removeItem } from './flow-files.ts';
import { analyzeInOrder } from './flow-run.ts';

const image = (name: string, type = 'image/png') => new File(['x'], name, { type });

describe('analyzeInOrder', () => {
  const run = (log: string[], over: Partial<Parameters<typeof analyzeInOrder>[0]> = {}) => ({
    count: 3,
    analyze: (index: number) => {
      log.push(`start ${String(index)}`);
      return Promise.resolve().then(() => {
        log.push(`end ${String(index)}`);
      });
    },
    skip: () => false,
    isCurrent: () => true,
    ...over,
  });

  it('analyzes screen 1, then screen 2, one at a time', async () => {
    const log: string[] = [];
    await analyzeInOrder(run(log));
    expect(log).toEqual(['start 0', 'end 0', 'start 1', 'end 1', 'start 2', 'end 2']);
  });

  it('skips a screen that was stopped while it waited, and goes on with the next', async () => {
    const log: string[] = [];
    await analyzeInOrder(run(log, { skip: (index) => index === 1 }));
    expect(log).toEqual(['start 0', 'end 0', 'start 2', 'end 2']);
  });

  it('stops when the flow was cleared', async () => {
    const log: string[] = [];
    let current = true;
    await analyzeInOrder(
      run(log, {
        analyze: (index) => {
          log.push(`start ${String(index)}`);
          current = false;
          return Promise.resolve();
        },
        isCurrent: () => current,
      }),
    );
    expect(log).toEqual(['start 0']);
  });
});

describe('the staging list', () => {
  it('adds files in order and keeps the order of the ones before', () => {
    const first = addStaged([], [image('a.png'), image('b.png')]);
    const second = addStaged(first.staged, [image('c.png')]);
    expect(second.staged.map((item) => item.file.name)).toEqual(['a.png', 'b.png', 'c.png']);
    expect(second.staged[0]?.key).toBe(first.staged[0]?.key);
    expect(second.message).toBeUndefined();
  });

  it('leaves out a file that is not an image and says so, and adds the others', () => {
    const result = addStaged([], [image('notes.txt', 'text/plain'), image('a.png')]);
    expect(result.staged.map((item) => item.file.name)).toEqual(['a.png']);
    expect(result.message).toBe('notes.txt: Choose a PNG, JPEG or WebP image.');
  });

  it('keeps at most 5 files and says which one was not added', () => {
    const six = ['1', '2', '3', '4', '5', '6'].map((name) => image(`${name}.png`));
    const result = addStaged([], six);
    expect(result.staged).toHaveLength(5);
    expect(result.message).toBe('A flow has at most 5 screenshots. 6.png was not added.');
  });

  it('moves and removes items, and leaves a list alone at its ends', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 'up')).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 'up')).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, 'down')).toEqual(['a', 'b', 'c']);
    expect(removeItem(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
  });
});
