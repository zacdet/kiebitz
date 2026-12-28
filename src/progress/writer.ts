/**
 * Writes what was recorded, one after the other. What cannot be written gets another chance with
 * whatever is written next.
 */
export class Writer<T> {
  /** What could not be written so far. */
  unwritten: readonly T[] = [];
  /**
   * The next one waits for this. If two overlapped, one that works could forget what the other could
   * not write.
   */
  private last: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly device: () => Promise<string>,
    private readonly add: (recorded: (T & { device: string })[]) => Promise<void>,
  ) {}

  /** Writes this, together with what could not be written so far. It never fails. */
  write(...recorded: readonly T[]): Promise<void> {
    return this.inTurn(async () => {
      const all = [...this.unwritten, ...recorded];
      if (all.length === 0) return;
      try {
        const device = await this.device();
        await this.add(all.map((one) => ({ ...one, device })));
        this.unwritten = [];
      } catch {
        this.unwritten = all;
      }
    });
  }

  /** Does something else that writes, as soon as everything before it is written or has failed. */
  inTurn<R>(work: () => Promise<R>): Promise<R> {
    const done = this.last.then(work, work);
    this.last = done;
    return done;
  }
}
