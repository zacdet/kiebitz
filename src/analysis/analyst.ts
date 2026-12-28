import type { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import type { ComparingEngine, Finding } from '../engine/engine';

/** So many of the best moves are shown. */
export const MOVES = 3;

/**
 * How many positions the engine looks at, for all these moves together. First for an answer at
 * once, and then for one that lasts. After that it rests.
 */
export const SOON = 100_000;
export const THOROUGH = 3_000_000;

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

  constructor(private readonly engine: ComparingEngine) {}

  /** Tells what is known, and once more whenever that changes. */
  async analyse(
    position: Chess,
    signal: AbortSignal,
    tell: (analysis: Analysis) => void,
  ): Promise<void> {
    const fen = makeFen(position.toSetup());
    const known = this.done.get(fen);
    if (known) return tell(known);
    let moves: Finding[] = [];
    for (const nodes of [SOON, THOROUGH]) {
      const found = await this.engine.bestMoves(position, MOVES, nodes, signal);
      if (signal.aborted) return;
      if (found.length) moves = found;
      const analysis = { moves, isFinal: nodes === THOROUGH };
      if (analysis.isFinal && found.length) this.done.set(fen, analysis);
      tell(analysis);
    }
  }
}
