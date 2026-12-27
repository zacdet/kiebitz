import type { Chess } from 'chessops/chess';
import type { NormalMove } from 'chessops/types';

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

/** Finds the best moves. Only this part of the app calculates ahead. */
export interface Engine {
  /**
   * Looks at so many positions that can follow this one. The same position and number always lead
   * to the same finding, on every device. There is none if the game is over, if the search was
   * called off, or if the engine does not work.
   */
  search(position: Chess, nodes: number, signal?: AbortSignal): Promise<Finding | undefined>;
}

/**
 * How many positions a search looks at if nobody waits longer than a moment for it. A number and
 * not a time, so that slow and fast devices find the same.
 */
export const NODES = 1_000_000;
