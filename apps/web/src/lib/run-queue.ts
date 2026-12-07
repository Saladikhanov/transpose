/**
 * The screens that wait for Analyze, and the one that runs now. One screen runs at a time (decision `flow-runs-one-screen-at-a-time`,
 * because of the model request limit), also when the person asks for Try again while another screen is read.
 * A screen is in the queue once. `run` must not throw: a failure is the state of that screen.
 */
export class RunQueue {
  private waiting: number[] = [];
  private running = false;
  private epoch = 0;

  private readonly run: (index: number) => Promise<void>;

  constructor(run: (index: number) => Promise<void>) {
    this.run = run;
  }

  /** Puts a screen at the end of the queue, and starts the queue when it is idle. A screen that waits already stays where it is. */
  add(index: number): void {
    if (!this.waiting.includes(index)) this.waiting.push(index);
    void this.pump();
  }

  /** Takes a waiting screen out of the queue. Returns false when it was not waiting (it runs now, or it is done). */
  remove(index: number): boolean {
    const before = this.waiting.length;
    this.waiting = this.waiting.filter((item) => item !== index);
    return this.waiting.length < before;
  }

  /** Empties the queue. The screen that runs now is not stopped here; the caller aborts it. Later `add` calls start a new run. */
  clear(): void {
    this.waiting = [];
    this.epoch += 1;
    this.running = false;
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const epoch = this.epoch;
    try {
      while (epoch === this.epoch) {
        const next = this.waiting.shift();
        if (next === undefined) break;
        await this.run(next);
      }
    } finally {
      if (epoch === this.epoch) this.running = false;
    }
  }
}
