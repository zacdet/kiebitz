import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding, Score } from '../engine/engine';
import type { Pack } from '../exercise/puzzle';
import { aftermath, type Cost } from './aftermath';
import { named } from './kinds';
import { lostBy, type Lost } from './lost';
import { play } from './play.test-support';
import { agreed, holds, reasonFor, withoutReason, type Missed, type NoReason } from './reason';

/** A wrong move at a puzzle from Lichess, as in `cases.json`. */
export interface Case {
  puzzle: Pack['puzzles'][number];
  /** How many moves of the puzzle come before the wrong one. */
  ply: number;
  wrong: string;
  /**
   * What it costs, if somebody has checked that by hand. It is missing at 9RXPO: there the app speaks
   * of material, but a longer search finds hardly any loss.
   */
  cost?: Cost;
  /** What the engine finds in the position after it. `pnpm why:cases` asks again. */
  after: WrittenFinding;
  /** The same at the start of the puzzle. */
  start: WrittenFinding;
  /** What it finds after the wrong move if it looks at twice as many positions. */
  deeper: WrittenFinding;
}

export type WrittenFinding = Score & { moves: string };

/** The game up to the wrong move. */
export function gameUpTo({ puzzle, ply, wrong }: Case): Line {
  return play(puzzle.fen, [...puzzle.moves.split(' ').slice(0, ply), wrong].join(' '));
}

/** The solution of the puzzle, at the position before the wrong move. */
export const solutionOf = ({ puzzle, ply }: Case): Line => play(puzzle.fen, puzzle.moves).at(ply);

export const writeFinding = ({ score, moves }: Finding): WrittenFinding => ({
  ...score,
  moves: moves.map(makeUci).join(' '),
});

export const readFinding = ({ moves, ...score }: WrittenFinding): Finding => ({
  score,
  moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove),
});

/** Why the move was wrong, if that is certain after everything that the engine has found. */
export function reasonOf(example: Case): Missed | undefined {
  const wrong = gameUpTo(example);
  const reason = reasonFor(wrong, solutionOf(example));
  const { after, deeper } = example;
  const isSure = reason && [after, deeper].every((one) => holds(reason, wrong, readFinding(one)));
  return isSure ? reason : undefined;
}

/** What the move loses, if that is certain after everything that the engine has found. */
export function lostAt(example: Case): Lost | undefined {
  const [wrong, solution] = [gameUpTo(example), solutionOf(example)];
  const findings = [example.after, example.deeper].map(readFinding);
  return agreed(findings.map((finding) => lostBy(wrong, solution, finding)));
}

/** What the app says next to the reply, if anything. */
export const saidAtReply = (example: Case): Lost | undefined => named('puzzles', lostAt(example));

/**
 * What the app says where the solution begins, also if no reason is certain. If it has only said next
 * to the reply what the move loses, it says nothing about it there.
 */
export function saidAbout(example: Case): Missed | NoReason | undefined {
  const { after, start } = example;
  const { cost } = aftermath(gameUpTo(example), readFinding(after), readFinding(start));
  const missed = named('puzzles', reasonOf(example));
  return missed ?? (saidAtReply(example) ? undefined : withoutReason(cost));
}
