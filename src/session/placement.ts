import type { NewResult } from '../progress/result';
import { firstAttempts, playedRounds } from './played';
import { nextInTurn, type Round } from './round';

/** How many puzzles the test has. */
const LENGTH = 20;

/**
 * How far off players may be when they say how strong they are, as a standard error. This is as
 * much as if nothing was known, so the test soon believes the results instead.
 */
const DOUBT = 500;

/**
 * Where the test begins for players who do not know how strong they are. They are more likely to be
 * beginners, and those should not fail at every one of the first puzzles.
 */
const UNKNOWN = 1200;

/**
 * What players can say about themselves, and how strong they usually are at puzzles then. That is
 * more than their rating in games: among 369 accounts on Lichess, 1500 in rapid games went with
 * about 1740 at puzzles.
 */
export const selfAssessments = [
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
  const start = { rating: selfAssessment ?? UNKNOWN, error: DOUBT };
  return {
    occasion: { kind: 'test', round: id, selfAssessment },
    length: LENGTH,
    next: (results, supply) => nextInTurn(id, results, supply, start),
  };
}

/** A placement test, as far as the player has got. */
export interface TestSoFar {
  round: Round;
  /** How many of its puzzles are done. */
  done: number;
  isOver: boolean;
}

/**
 * The test that counts, if any has begun. There may be several, from several devices. Then one that
 * is over is enough. As long as none is, it is the one played last.
 */
export function testSoFar(results: readonly NewResult[]): TestSoFar | undefined {
  const tests = playedRounds(firstAttempts(results.filter(({ kind }) => kind === 'test')));
  const over = tests.findLast(({ results }) => results.length >= LENGTH);
  const test = over ?? tests.toSorted((a, b) => a.end - b.end).at(-1);
  if (test?.kind !== 'test') return undefined;
  return {
    round: placementTest(test.round, test.selfAssessment),
    done: test.results.length,
    isOver: test === over,
  };
}

/**
 * Whether the app offers the test by itself: as long as there was no round yet, or the last one was
 * a test and none is over. Whoever has begun another round since has skipped it. Puzzles that were
 * solved freely belong to no round.
 */
export function isTestDue(results: readonly NewResult[]): boolean {
  const last = results.findLast(({ kind }) => kind !== 'free');
  return !last || (last.kind === 'test' && !testSoFar(results)!.isOver);
}
