import type { Mark } from '../../src/board/marks';

/** What a test decides in place of the program. */
export interface Program {
  canMove: boolean;
  marks: Mark[];
  /** Shows a line of text above the board, which pushes it down. */
  hint: boolean;
  /** Play a move of the player, refuse it, or go on to a page without a board. */
  answer: 'play' | 'refuse' | 'leave';
}
