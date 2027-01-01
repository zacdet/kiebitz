import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { hasToStartAnew, startAnew } from '../engine/anew';
import type { Finding, SharedEngine } from '../engine/engine';
import { byTimer, type Rest } from '../progress/rests';

/** So many of the best moves are shown. */
export const MOVES = 3;

/**
 * How many positions the engine looks at, for all these moves together. First for an answer at
 * once, and then for one that lasts. After that it rests.
 */
export const SOON = 100_000;
export const THOROUGH = 3_000_000;

/**
 * So many milliseconds after its last answer, the engine is unloaded. It would take 70 MB for as long as
 * somebody thinks. The next search loads it without any rest, as the first one does when the page opens,
 * so its answer comes only a moment later.
 */
const PATIENCE = 5000;

/** What is known about a position. */
export interface Analysis {
  /** The best moves, from the best on down. */
  moves: Finding[];
  /** Nothing more will come. If there are no moves by then, the engine does not work. */
  isFinal: boolean;
}

/** Asks the engine about the positions that somebody looks at. */
export class Analyst {
  /** What it has found in the end, by position. A second search would only find the same. */
  private readonly done = new Map<string, Analysis>();
  /** Over as soon as the engine can work again. */
  private starting?: Promise<void>;
  /** Says that nobody looks at the latest position any more. */
  private latest?: AbortSignal;

  constructor(
    private readonly engine: SharedEngine,
    private readonly rest: Rest = byTimer,
  ) {}

  /** Tells what is known, and once more whenever that changes. */
  async analyse(
    position: Chess,
    signal: AbortSignal,
    tell: (analysis: Analysis) => void,
  ): Promise<void> {
    const fen = makeFen(position.toSetup());
    const known = this.done.get(fen);
    if (known) {
      tell(known);
      return this.unloadLater(signal);
    }
    this.latest = signal;
    let moves: Finding[] = [];
    for (const nodes of [SOON, THOROUGH]) {
      // Nearly always, the first answer is there by then.
      if (hasToStartAnew(this.engine, nodes)) {
        this.starting = startAnew(this.engine, () => !this.latest?.aborted, this.rest);
      }
      if (this.starting) await this.starting;
      if (signal.aborted) return;
      const found = await this.engine.bestMoves(position, MOVES, nodes, signal);
      if (signal.aborted) return;
      if (found.length) moves = found;
      const analysis = { moves, isFinal: nodes === THOROUGH };
      if (analysis.isFinal && found.length) this.done.set(fen, analysis);
      tell(analysis);
    }
    await this.unloadLater(signal);
  }

  private async unloadLater(signal: AbortSignal): Promise<void> {
    await this.rest(PATIENCE);
    if (!signal.aborted) this.engine.unload();
  }
}
