import { describe, expect, it } from 'vitest';
import { RunQueue } from './run-queue.ts';

describe('RunQueue', () => {
  const setup = () => {
    const log: string[] = [];
    const gates = new Map<number, () => void>();
    const queue = new RunQueue(
      (index) =>
        new Promise<void>((resolve) => {
          log.push(`start ${String(index)}`);
          gates.set(index, () => {
            log.push(`end ${String(index)}`);
            resolve();
          });
        }),
    );
    const finish = async (index: number) => {
      gates.get(index)?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    return { log, queue, finish };
  };

  it('runs the screens one after another, in the order they were added', async () => {
    const { log, queue, finish } = setup();
    [0, 1, 2].forEach((index) => {
      queue.add(index);
    });
    expect(log).toEqual(['start 0']);
    await finish(0);
    await finish(1);
    await finish(2);
    expect(log).toEqual(['start 0', 'end 0', 'start 1', 'end 1', 'start 2', 'end 2']);
  });

  it('puts a retried screen behind the one that runs, and runs it once', async () => {
    const { log, queue, finish } = setup();
    queue.add(0);
    queue.add(2);
    queue.add(2);
    expect(queue.remove(2)).toBe(true);
    queue.add(2);
    expect(log).toEqual(['start 0']);
    await finish(0);
    await finish(2);
    expect(log).toEqual(['start 0', 'end 0', 'start 2', 'end 2']);
  });

  it('does not remove a screen that runs now', () => {
    const { queue } = setup();
    queue.add(0);
    expect(queue.remove(0)).toBe(false);
  });

  it('stops after clear, and starts again for a new add', async () => {
    const { log, queue, finish } = setup();
    queue.add(0);
    queue.add(1);
    queue.clear();
    await finish(0);
    expect(log).toEqual(['start 0', 'end 0']);
    queue.add(3);
    expect(log).toEqual(['start 0', 'end 0', 'start 3']);
  });
});
