import type { NewResult, Occasion } from '../progress/result';
import { assess, type Profile } from '../rating/rating';

/** A round that was played. It counts as one from its first result on, whether it was finished or not. */
export type PlayedRound<R extends NewResult> = Exclude<Occasion, { kind: 'free' }> & {
  /** Its own results. */
  results: R[];
  /** How many of all results there were when it ended. */
  end: number;
};

/** Whether a result belongs to the round with this id. */
export const isFrom =
  (id: string) =>
  (result: NewResult): boolean =>
    result.kind !== 'free' && result.round === id;

/** What is known about the player without the round with this id. */
export const profileWithout = (id: string, results: readonly NewResult[]): Profile =>
  assess(results.filter((result) => !isFrom(id)(result)));

/**
 * All rounds, in the order in which they began. The results have to be in order as well. A puzzle
 * counts once in a round, as it was answered first: when a test goes on in another window, the same
 * puzzle may be answered in both.
 */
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
    if (round.results.some(({ puzzle }) => puzzle.id === result.puzzle.id)) return;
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
  const round = playedRounds(results).find(({ round }) => round === id);
  if (!round) return undefined;
  const all = results.slice(0, round.end);
  return {
    solved: round.results.filter(({ solved }) => solved).length,
    count: round.results.length,
    before: profileWithout(id, all),
    after: assess(all),
  };
}
