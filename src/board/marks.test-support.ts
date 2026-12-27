import { makeSquare } from 'chessops/util';
import type { Mark } from './marks';

/** Marks as tests write them: arrows like "e2g1" and circles like "g3". */
export const written = (marks: Mark[]): string[] =>
  marks
    .map((mark) =>
      mark.kind === 'arrow' ? makeSquare(mark.from) + makeSquare(mark.to) : makeSquare(mark.square),
    )
    .sort();
