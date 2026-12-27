import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding, Score } from '../engine/engine';
import type { Pack } from '../exercise/puzzle';
import { play } from './play.test-support';
import type { Cost } from './aftermath';

/** A wrong move at a puzzle from Lichess, as in `cases.json`. */
export interface Case {
  puzzle: Pack['puzzles'][number];
  /** How many moves of the puzzle come before the wrong one. */
  ply: number;
  wrong: string;
  /** What it costs. Each one was checked by hand. */
  cost: Cost;
  /** What the engine finds in the position after it. `pnpm why:cases` asks again. */
  after: WrittenFinding;
  /** The same at the start of the puzzle. */
  start: WrittenFinding;
}

type WrittenFinding = Score & { moves: string };

/** The game up to the wrong move. */
export function gameUpTo({ puzzle, ply, wrong }: Case): Line {
  return play(puzzle.fen, [...puzzle.moves.split(' ').slice(0, ply), wrong].join(' '));
}

export const writeFinding = ({ score, moves }: Finding): WrittenFinding => ({
  ...score,
  moves: moves.map(makeUci).join(' '),
});

export const readFinding = ({ moves, ...score }: WrittenFinding): Finding => ({
  score,
  moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove),
});
