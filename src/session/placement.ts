import type { NewResult } from '../progress/result';
import { isFrom } from './played';
import { nextInTurn, type Round } from './round';

/** How many puzzles the placement test has. */
const LENGTH = 20;

/**
 * How far off players may be when they say how strong they are, as a standard error. This is as
 * much as if nothing was known, so the test soon believes the results instead.
 */
const DOUBT = 500;

/**
 * The placement test: it finds out how strong a player is of whom hardly anything is known yet.
 * What players say about themselves only decides how hard the first puzzles are. It is a rating, and
 * not there if they do not know.
 */
export function placementTest(id: string, selfAssessment?: number): Round {
  const start = selfAssessment === undefined ? undefined : { rating: selfAssessment, error: DOUBT };
  return {
    occasion: { kind: 'test', round: id, selfAssessment },
    length: LENGTH,
    next: (results, supply) => nextInTurn(id, results, supply, start),
  };
}

/** The test that was played last, and how many of its puzzles are done. */
export function lastTest(
  results: readonly NewResult[],
): { round: Round; done: number } | undefined {
  const last = results.findLast((result) => result.kind === 'test');
  return (
    last && {
      round: placementTest(last.round, last.selfAssessment),
      done: results.filter(isFrom(last.round)).length,
    }
  );
}

/**
 * Whether the app offers the test by itself: as long as there was no round yet, or the last thing
 * the player did was a test that is not over. Whoever has done anything else instead has skipped it.
 */
export function isTestDue(results: readonly NewResult[]): boolean {
  const last = results.findLast(({ kind }) => kind !== 'free');
  return !last || (last.kind === 'test' && lastTest(results)!.done < LENGTH);
}
