import type { NormalMove } from 'chessops/types';
import { parseUci } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding, Score } from '../engine/engine';
import type { Pack } from '../exercise/puzzle';
import { play } from './play.test-support';
import type { Cost } from './reply';

/** A wrong move at a puzzle from Lichess, as in `cases.json`. */
export interface Case {
  puzzle: Pack['puzzles'][number];
  /** How many moves of the puzzle come before the wrong one. */
  ply: number;
  wrong: string;
  /** What it costs. Each one was checked by hand. */
  cost: Cost;
  /** What the engine finds in the position after it. `pnpm why:cases` asks again. */
  reply: Score & { moves: string };
  /** The same at the start of the puzzle. */
  start: Score & { moves: string };
}

/** The game up to the wrong move. */
export function wrongMove({ puzzle, ply, wrong }: Case): Line {
  return play(puzzle.fen, [...puzzle.moves.split(' ').slice(0, ply), wrong].join(' '));
}

export function readFinding({ moves, ...score }: Case['reply']): Finding {
  return { score, moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove) };
}
