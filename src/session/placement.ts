import type { NewResult } from '../progress/result';
import { isFrom } from './played';
import { nextInTurn, type Round } from './round';

/**
 * How far off players may be when they say how strong they are, as a standard error. This is as
 * much as if nothing was known, so the test soon believes the results instead.
 */
const DOUBT = 500;

/**
 * What players can say about themselves, and how strong they usually are at puzzles then. That is
 * more than their rating in games: 1500 in rapid games on Lichess goes with about 1740 here.
 */
export const answers = [
  { key: 'rules', rating: 900 },
  { key: 'sometimes', rating: 1300 },
  { key: 'regularly', rating: 1700 },
  { key: 'club', rating: 2100 },
  { key: 'unknown', rating: undefined },
] as const;

/**
 * The placement test: it finds out how strong a player is of whom hardly anything is known yet.
 * What players say about themselves only decides how hard the first puzzles are. It is a rating, and
 * not there if they do not know.
 */
export function placementTest(id: string, selfAssessment?: number): Round {
  const start = selfAssessment === undefined ? undefined : { rating: selfAssessment, error: DOUBT };
  return {
    occasion: { kind: 'test', round: id, selfAssessment },
    length: 20,
    next: (results, supply) => nextInTurn(id, results, supply, start),
  };
}

/** A placement test that has begun. */
export interface TestSoFar {
  round: Round;
  /** How many of its puzzles are done. */
  done: number;
  isOver: boolean;
}

/** The test that was played last. */
export function lastTest(results: readonly NewResult[]): TestSoFar | undefined {
  const last = results.findLast((result) => result.kind === 'test');
  if (!last) return undefined;
  const round = placementTest(last.round, last.selfAssessment);
  const done = results.filter(isFrom(last.round)).length;
  return { round, done, isOver: done >= round.length };
}

/**
 * Whether the app offers the test by itself: as long as there was no round yet, or the last thing
 * the player did was a test that is not over. Whoever has done anything else instead has skipped it.
 */
export function isTestDue(results: readonly NewResult[]): boolean {
  const last = results.findLast(({ kind }) => kind !== 'free');
  return !last || (last.kind === 'test' && !lastTest(results)!.isOver);
}
