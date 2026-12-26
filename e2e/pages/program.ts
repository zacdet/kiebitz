import type { Color } from 'chessops/types';
import type { Mark } from '../../src/board/marks';

/** What a test decides in place of the program. */
export interface Program {
  /** How much room the board gets, in pixels. */
  width: number;
  /** The side at the bottom. */
  orientation: Color;
  canMove: boolean;
  marks: Mark[];
  /** Shows a line of text above the board, which pushes it down. */
  notice: boolean;
  /** Play a move of the player, refuse it, or go on without the board, at once or a moment later. */
  answer: 'play' | 'refuse' | 'leave' | 'leave later';
}
