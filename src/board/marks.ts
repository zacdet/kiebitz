import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Square } from 'chessops/types';
import { makeSquare } from 'chessops/util';

/**
 * Something the program shows on the board. In the whole app, blue arrows belong to the player and
 * red ones to the opponent, no matter who has White.
 */
export type Mark =
  /**
   * What a piece attacks or guards, or where it goes. Set `theirs` for every arrow that starts at
   * a piece of the opponent: that makes it red.
   */
  | { kind: 'arrow'; from: Square; to: Square; theirs?: boolean }
  /** Where to look. It is blue, whatever stands there: the player is the one to look. */
  | { kind: 'circle'; square: Square }
  /** ✓ and ✗, and ? where the player has to say what is right */
  | { kind: 'right' | 'wrong' | 'unsure'; square: Square };

const kinds: Record<Mark['kind'], true> = {
  arrow: true,
  circle: true,
  right: true,
  wrong: true,
  unsure: true,
};

/**
 * Whether the board can show it. What has been kept with a game may come from a newer version of the
 * app, or from a damaged file. With a kind that this one does not know, no piece would move any more.
 */
export const canShow = (mark: Mark | null): boolean =>
  !!mark && Object.keys(kinds).includes(mark.kind);

/** Stands out from the green in which players draw unless they hold down another key. */
const brush = 'blue';
const theirBrush = 'red';

export function toShape(mark: Mark): DrawShape {
  switch (mark.kind) {
    case 'arrow':
      return {
        orig: makeSquare(mark.from),
        dest: makeSquare(mark.to),
        brush: mark.theirs ? theirBrush : brush,
      };
    case 'circle':
      return { orig: makeSquare(mark.square), brush };
    case 'right':
      return { orig: makeSquare(mark.square), label: { text: '✓', fill: '#15781b' } };
    case 'wrong':
      return { orig: makeSquare(mark.square), label: { text: '✗', fill: '#882020' } };
    case 'unsure':
      return { orig: makeSquare(mark.square), label: { text: '?', fill: '#003088' } };
  }
}
