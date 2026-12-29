import type { Attempt } from '../game/entry';
import type { NewResult, Occasion } from '../progress/result';
import { assess, type Profile } from '../rating/rating';

/** A round that was played. It counts as one from its first result on, whether it was finished or not. */
export type PlayedRound<R extends NewResult> = Exclude<Occasion, { kind: 'free' }> & {
  /** Its own results. */
  results: R[];
  /** How many of all results there were when it ended. */
  end: number;
};

/** Whether a result or an attempt at a blunder belongs to the round with this id. */
export const isFrom =
  (id: string) =>
  (done: NewResult | Attempt): boolean =>
    done.kind !== 'free' && done.round === id;

/** What the player has done in the round with this id: at puzzles, and at blunders of theirs. */
export const doneIn = (
  id: string,
  results: readonly NewResult[],
  atBlunders: readonly Attempt[] = [],
): (NewResult | Attempt)[] => [...results, ...atBlunders].filter(isFrom(id));

/** What is known about the player without the round with this id. */
export const profileWithout = (id: string, results: readonly NewResult[]): Profile =>
  assess(results.filter((result) => !isFrom(id)(result)));

/**
 * These results, but of every puzzle only the first attempt in a test. There may be a second one if
 * the test goes on in another window: a puzzle that is done there may still be on the board here.
 * Every other round belongs to one window alone.
 */
export function firstAttempts<R extends NewResult>(results: readonly R[]): R[] {
  const seen = new Set<string>();
  return results.filter((result) => {
    if (result.kind !== 'test') return true;
    const attempt = `${result.round} ${result.puzzle.id}`;
    if (seen.has(attempt)) return false;
    seen.add(attempt);
    return true;
  });
}

/** All rounds, in the order in which they began. The results have to be in order as well. */
export function playedRounds<R extends NewResult>(results: readonly R[]): PlayedRound<R>[] {
  const rounds = new Map<string, PlayedRound<R>>();
  results.forEach((result, i) => {
    if (result.kind === 'free') return;
    let round = rounds.get(result.round);
    if (!round) {
      const { kind, round: id } = result;
      const occasion =
        kind === 'test'
          ? { kind, round: id, selfAssessment: result.selfAssessment }
          : kind === 'exercise'
            ? { kind, round: id, exercise: result.exercise }
            : { kind, round: id };
      round = { ...occasion, results: [], end: 0 };
      rounds.set(id, round);
    }
    round.results.push(result);
    round.end = i + 1;
  });
  return [...rounds.values()];
}

/** What a round has led to. */
export interface Outcome {
  solved: number;
  count: number;
  before: Profile;
  after: Profile;
}

/** What the round with this id has changed. Results that came after it make no difference. */
export function outcomeOf(id: string, results: readonly NewResult[]): Outcome | undefined {
  const attempts = firstAttempts(results);
  const round = playedRounds(attempts).find(({ round }) => round === id);
  if (!round) return undefined;
  const all = attempts.slice(0, round.end);
  return {
    solved: round.results.filter(({ solved }) => solved).length,
    count: round.results.length,
    before: profileWithout(id, all),
    after: assess(all),
  };
}
