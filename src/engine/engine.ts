import type { Chess } from 'chessops/chess';
import type { NormalMove } from 'chessops/types';
import stockfish from 'stockfish/package.json' with { type: 'json' };
import type { Line } from '../board/line';

/** Another version may find something else with the same search. */
export const ENGINE_VERSION = stockfish.version;

/** How good a position is for the side to move. */
export type Score =
  /** In hundredths of a pawn */
  | { cp: number }
  /** In how many moves it gives mate. Below zero: in how many it is mated. */
  | { mate: number };

/** What a search has found. */
export interface Finding {
  score: Score;
  /** The best move, and how it may go on after it. */
  moves: NormalMove[];
}

/** Finds the best moves. */
export interface Engine {
  /** The next search takes longer than others, because the engine has to be loaded for it. */
  readonly hasToLoad?: boolean;
  /**
   * Looks at so many positions that can follow this one. The same position and number always lead
   * to the same finding, on every device. There is none if the game is over, if the search was
   * called off, or if the engine does not work.
   */
  search(position: Chess, nodes: number, signal?: AbortSignal): Promise<Finding | undefined>;
}

/** Finds several of the best moves at once. */
export interface ComparingEngine extends Engine {
  /**
   * The same as `search` for so many moves, from the best on down. There are fewer if the position
   * does not have that many, so `Infinity` stands for all of them. There is none where `search`
   * finds nothing, nor if the search was over before every move had its turn. For all moves of a
   * position, up to 70 of them, 20,000 nodes were always enough.
   *
   * Whoever has a line can give that instead of the position it has on the board. Only then does the
   * engine know what was on the board before, and that a position is a draw when it comes up for the
   * third time.
   *
   * With a depth, it looks no more than so many half-moves ahead, so it sees less. There still has
   * to be a number of nodes, because some searches never get to the end of their depth.
   */
  bestMoves(
    position: Chess | Line,
    count: number,
    nodes: number,
    signal?: AbortSignal,
    depth?: number,
  ): Promise<Finding[]>;
}

/** Works for everybody in the app, on one search at a time. */
export interface SharedEngine extends ComparingEngine {
  /**
   * The same engine for whatever nobody waits for. Its searches let all others go first, even if
   * they have already begun. Then they begin anew, so they find the same as if nobody had come.
   */
  readonly inBackground: ComparingEngine;
  /**
   * How much it has worked since it was loaded: all positions that it has looked at, and for every
   * search `START` more.
   */
  readonly worked: number;
  /**
   * Gives back all the memory that the engine takes. The next search loads it again. If it is in the
   * middle of one, that one begins anew, unless it is about a single position: that finds nothing and
   * only loads the engine.
   */
  unload(): void;
}

/**
 * How many positions a search looks at if nobody waits longer than a moment for it. A number and
 * not a time, so that slow and fast devices find the same.
 */
export const NODES = 1_000_000;
