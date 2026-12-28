import type { Color } from 'chessops/types';

/**
 * One step in what is kept of a game. It never changes once it is there, and whatever else there is
 * to know about the game comes from its entries.
 */
export type Entry = Beginning | Move | TakenBack | End;

/** Everything that has to be known about a game from the start on. */
export interface Beginning {
  kind: 'beginning';
  /** The side that the player has. */
  player: Color;
  /**
   * Whom they play against. The same number may stand for somebody else in another version of the
   * opponents.
   */
  opponent: { number: number; version: number };
  /** The version of the engine that the opponent asks. */
  engine: string;
  /** The position that the game begins with, as a FEN. */
  start: string;
  /** With the same lot, an opponent always makes the same move in the same position. */
  lot: string;
  /** Whether the game stops after a blunder. */
  halts: boolean;
  /**
   * How strong the player is, as a rating. What a blunder is depends on that, so it has to stay the
   * same for old games when the player gets better.
   */
  strength: number;
}

export interface Move {
  kind: 'move';
  /** The way chess programs write it, such as e2e4 or a7a8q. Castling is a move of the king. */
  move: string;
  /** How long it took, in milliseconds. */
  duration: number;
}

export interface TakenBack {
  kind: 'takenBack';
  /** How many moves of both sides are left. */
  ply: number;
}

/** If moves are taken back after it, the game goes on. */
export interface End {
  kind: 'end';
  by: 'checkmate' | 'stalemate' | 'tooFewPieces' | 'repetition' | 'fiftyMoves' | 'resignation';
  /** The side that has won. There is none if it is a draw. */
  winner?: Color;
}
