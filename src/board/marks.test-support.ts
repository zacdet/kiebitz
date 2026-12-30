import { makeSquare } from 'chessops/util';
import type { Mark } from './marks';

/** Marks as tests write them: arrows like "e2g1" and circles like "g3". */
export const written = (marks: Mark[]): string[] =>
  marks
    .map((mark) =>
      mark.kind === 'arrow' ? makeSquare(mark.from) + makeSquare(mark.to) : makeSquare(mark.square),
    )
    .sort();

/** The same as they look on the board: "red f7d8" for an arrow of the opponent, "circle h8". */
export const drawn = (marks: Mark[] = []): string[] =>
  marks.map((mark) =>
    mark.kind === 'arrow'
      ? `${mark.theirs ? 'red' : 'blue'} ${makeSquare(mark.from)}${makeSquare(mark.to)}`
      : `${mark.kind} ${makeSquare(mark.square)}`,
  );
