import { shortId } from '../game/entry';
import type { Kept } from './storage';
import { Turns } from './turns';

/**
 * Writes what was recorded, one after the other. If two overlapped, one that works could forget what
 * the other could not write. What cannot be written gets another chance with whatever is written
 * next.
 *
 * What the engine has found in a game may take up more room than all of its moves, but it can find
 * that again. So if not everything can be written, the evaluations wait and the rest does not.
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
      if (await this.tryToWrite(all)) this.unwritten = [];
      else {
        const { evaluations, others } = apart(all);
        const isRestWritten = evaluations.length > 0 && (await this.tryToWrite(others));
        this.unwritten = isRestWritten ? evaluations : all;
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

  /** Whether it could be written. */
  private async tryToWrite(recorded: readonly T[]): Promise<boolean> {
    try {
      await this.add(await this.signed(recorded));
      return true;
    } catch {
      return false;
    }
  }

  /** The way they are kept. */
  private async signed(recorded: readonly T[]): Promise<(T & { device: string })[]> {
    const device = await this.device();
    return recorded.map((one) => ({ ...one, device }));
  }
}

/**
 * The evaluations, and everything else as if they were not there. An entry of a game only counts if
 * the one that it names is there. So what came after an evaluation names the one before that.
 */
function apart<T extends Kept>(recorded: readonly T[]): { evaluations: T[]; others: T[] } {
  const evaluations: T[] = [];
  const others: T[] = [];
  /** What each of the evaluations names, or the one before that if it is one as well. */
  const before = new Map<string, string>();
  for (const one of recorded) {
    const { kind, after = '' } = one as { kind?: string; after?: string };
    const named = before.get(after);
    if (kind === 'evaluation') {
      evaluations.push(one);
      before.set(shortId(one.id), named ?? after);
    } else others.push(named ? { ...one, after: named } : one);
  }
  return { evaluations, others };
}
