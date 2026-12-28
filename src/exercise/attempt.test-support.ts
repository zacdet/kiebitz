// For tests: puzzles, moves, and what an attempt at them shows.
import { makeBoardFen } from 'chessops/fen';
import type { NormalMove, SquareName } from 'chessops/types';
import { parseSquare, parseUci } from 'chessops/util';
import type { Mark } from '../board/marks';
import type { Cost } from '../why/aftermath';
import type { Answer } from '../why/ask';
import type { Lost } from '../why/lost';
import type { Attempt } from './attempt';

export const move = (uci: string) => parseUci(uci) as NormalMove;

export const square = (name: SquareName) => parseSquare(name);
export const arrow = (from: SquareName, to: SquareName): Mark => ({
  kind: 'arrow',
  from: square(from),
  to: square(to),
});
/** What the opponent does has another colour. */
export const theirs = (from: SquareName, to: SquareName): Mark => ({
  ...(arrow(from, to) as Mark & { kind: 'arrow' }),
  theirs: true,
});
export const circle = (name: SquareName): Mark => ({ kind: 'circle', square: square(name) });
export const right = (name: SquareName): Mark => ({ kind: 'right', square: square(name) });
export const wrong = (name: SquareName): Mark => ({ kind: 'wrong', square: square(name) });

export const board = (attempt: Attempt) => makeBoardFen(attempt.line.position.board);
export const shown = (attempt: Attempt) => ({ board: board(attempt), marks: attempt.marks });

/** What happens without the player, up to the point where it is up to them. */
export function watch(attempt: Attempt): Attempt[] {
  const next = attempt.proceed();
  return next === attempt ? [] : [next, ...watch(next)];
}

/** The same, but only where it leads. */
export const rest = (attempt: Attempt): Attempt => watch(attempt).at(-1) ?? attempt;

/** What the engine says about the wrong move: these moves follow. */
export const follows = (
  attempt: Attempt,
  moves: string,
  cost?: Cost,
  isSure?: boolean,
): Answer => ({
  line: attempt.question!.wrong.followedBy(moves.split(' ').map(move)),
  cost,
  isSure,
});

/** https://lichess.org/training/y0Utw: Black wins the queen with a fork, in two moves. */
export const fork = {
  fen: '4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1 w - - 0 31',
  moves: ['a5c6', 'f4e2', 'g1h2', 'e2g3'],
  area: 'tactics' as const,
  themes: ['fork', 'short'],
};
/** What the knight falls for if it goes to the edge instead. */
export const losesKnight: Lost = {
  kind: 'newSquare',
  says: 'newSquare',
  pieces: ['knight'],
  about: square('h5'),
};
/** What the board shows once the knight attacks both. */
export const forked = [arrow('e2', 'g1'), arrow('e2', 'g3'), circle('g3')];

/** Both rooks can give mate on the last rank. The solution names only one of them. */
export const twoMates = {
  fen: '6k1/3n1ppp/8/8/8/8/5PPP/RR4K1 b - - 0 1',
  moves: ['d7c5', 'a1a8'],
  area: 'tactics' as const,
  themes: [],
};

/** https://lichess.org/training/W2kmg: the king leaves his rook without cover. */
export const hangs = {
  fen: '1R6/2pr4/5p2/R1k2r2/1p6/7P/6P1/6K1 b - - 1 44',
  moves: ['c5d6', 'a5f5', 'd7d8', 'b8d8'],
  area: 'tactics' as const,
  themes: ['hangingPiece'],
};
