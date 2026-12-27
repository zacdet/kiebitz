import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Square } from 'chessops/types';
import { makeSquare } from 'chessops/util';

/** Something the program shows on the board. */
export type Mark =
  /** What a piece attacks or where it goes. It may be one of the opponent's. */
  | { kind: 'arrow'; from: Square; to: Square; theirs?: boolean }
  | { kind: 'circle'; square: Square }
  /** ✓ and ✗ */
  | { kind: 'right' | 'wrong'; square: Square };

/** Stands out from the green in which players draw unless they hold down another key. */
const brush = 'blue';
/** For what the opponent does */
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
  }
}
