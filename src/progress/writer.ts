import type { Kept } from './storage';
import { Turns } from './turns';

/**
 * Writes what was recorded, one after the other. If two overlapped, one that works could forget what
 * the other could not write. What cannot be written gets another chance with whatever is written
 * next.
 */
export class Writer<T extends Kept> extends Turns {
  /** What could not be written so far. */
  unwritten: readonly T[] = [];

  constructor(
    private readonly device: () => Promise<string>,
    private readonly add: (recorded: (T & { device: string })[]) => Promise<void>,
  ) {
    super();
  }

  /** Writes this, together with what could not be written so far. It never fails. */
  write(...recorded: readonly T[]): Promise<void> {
    return this.inTurn(async () => {
      const all = [...this.unwritten, ...recorded];
      if (all.length === 0) return;
      try {
        await this.add(await this.signed(all));
        this.unwritten = [];
      } catch {
        this.unwritten = all;
      }
    });
  }

  /** All that is kept, together with what could not be written so far. */
  async complete(kept: readonly Kept[]): Promise<readonly Kept[]> {
    if (this.unwritten.length === 0) return kept;
    const ids = new Set(kept.map(({ id }) => id));
    // One may be in both, if it was written and only the answer was lost.
    const others = this.unwritten.filter(({ id }) => !ids.has(id));
    return [...kept, ...(await this.signed(others))];
  }

  /** The way they are kept. */
  private async signed(recorded: readonly T[]): Promise<(T & { device: string })[]> {
    const device = await this.device();
    return recorded.map((one) => ({ ...one, device }));
  }
}
