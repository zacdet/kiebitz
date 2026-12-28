import type { Color } from 'chessops/types';

/** A whole game, as in `cases.json`. The opponent has asked the real engine for every move. */
export interface Case {
  opponent: number;
  player: Color;
  /**
   * Some games go on for so many half-moves at least, because after the first eight of them the
   * better opponents choose by another rule. In all others, the player loses as fast as possible.
   */
  least?: number;
  lot: string;
  /** The moves of both sides, up to the end. */
  moves: string;
}
