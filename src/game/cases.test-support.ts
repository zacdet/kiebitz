import type { Color } from 'chessops/types';

/** A whole game, as in `cases.json`. The opponent has asked the real engine for every move. */
export interface Case {
  opponent: number;
  player: Color;
  lot: string;
  /** The moves of both sides, up to the end. */
  moves: string;
}
