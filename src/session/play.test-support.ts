// For tests: players who play whole rounds.
import { puzzles } from '../../content/packs.test-support';
import type { Puzzle } from '../exercise/puzzle';
import { supplyOf } from '../exercise/supply.test-support';
import type { NewResult } from '../progress/result';
import { following, type Round, type Step } from './round';

/** The puzzles that come with the app. */
export const fullSupply = supplyOf(puzzles);

export const resultOf = (
  round: Round,
  { id, rating, deviation, area }: Puzzle,
  solved: boolean,
): NewResult => ({
  ...round.occasion,
  puzzle: { id, rating, deviation, area },
  solved,
  duration: 5000,
});

/** Plays a round to its end. The results come after those that are there already. */
export async function play(
  round: Round,
  solved: (puzzle: Puzzle) => boolean,
  results: readonly NewResult[] = [],
  supply = fullSupply,
): Promise<NewResult[]> {
  const all = [...results];
  let step: Step | undefined;
  while ((step = await following(round, all, supply))) {
    all.push(resultOf(round, step.puzzle, solved(step.puzzle)));
  }
  return all.slice(results.length);
}

/**
 * Plays a round to its end while these results stay the last ones, whatever comes. That is how it
 * goes if the clock was ahead for them, because the app sorts all results by their time.
 */
export async function playBefore(last: readonly NewResult[], round: Round): Promise<NewResult[]> {
  const own: NewResult[] = [];
  let step: Step | undefined;
  while ((step = await following(round, [...own, ...last], fullSupply))) {
    own.push(resultOf(round, step.puzzle, upTo(1500)(step.puzzle)));
  }
  return own;
}

/** A player who solves every puzzle up to this rating, and none above. */
export const upTo =
  (rating: number) =>
  (puzzle: Puzzle): boolean =>
    puzzle.rating <= rating;

/** Results that lead to about this rating: one half of puzzles that are this hard was solved. */
export const strength = (rating: number): NewResult[] =>
  Array.from({ length: 60 }, (_, i) => ({
    kind: 'test',
    round: 'the test',
    puzzle: {
      id: `test ${i}`,
      rating,
      deviation: 80,
      area: (['tactics', 'calculation', 'endgame'] as const)[i % 3]!,
    },
    solved: i % 2 === 0,
    duration: 5000,
  }));

export const ids = (results: readonly NewResult[]) => results.map(({ puzzle }) => puzzle.id);

export const share = (results: readonly NewResult[]) =>
  results.filter(({ solved }) => solved).length / results.length;
