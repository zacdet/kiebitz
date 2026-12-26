import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Square } from 'chessops/types';
import { makeSquare } from 'chessops/util';

/** Something the program shows on the board. */
export type Mark =
  | { kind: 'arrow'; from: Square; to: Square }
  | { kind: 'circle'; square: Square }
  /** ✓ and ✗ */
  | { kind: 'right' | 'wrong'; square: Square };

/** Stands out from the green in which players draw unless they hold down another key. */
const brush = 'blue';

export function toShape(mark: Mark): DrawShape {
  switch (mark.kind) {
    case 'arrow':
      return { orig: makeSquare(mark.from), dest: makeSquare(mark.to), brush };
    case 'circle':
      return { orig: makeSquare(mark.square), brush };
    case 'right':
      return { orig: makeSquare(mark.square), label: { text: '✓', fill: '#15781b' } };
    case 'wrong':
      return { orig: makeSquare(mark.square), label: { text: '✗', fill: '#882020' } };
  }
}
