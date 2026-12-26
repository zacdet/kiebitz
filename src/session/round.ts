import { measuredAreas, type Puzzle } from '../exercise/puzzle';
import type { Area, NewResult, Occasion } from '../progress/result';
import { measures, strengthIn } from '../rating/rating';
import { lot } from './lot';
import { isFrom, profileWithout } from './played';

/** What a player does in one go. */
export interface Round {
  /** What its puzzles are given for. It goes into every result and contains the id of the round. */
  occasion: Exclude<Occasion, { kind: 'free' }>;
  /** How many puzzles it has. */
  length: number;
  /**
   * The next puzzle, or nothing if none is left. `following` ends the round when it has all its
   * puzzles, so this does not have to. It depends only on the results so far, in the order in which
   * they happened, on the puzzles there are and on the id of the round. So a round that was
   * interrupted goes on with the same puzzle.
   */
  next: (results: readonly NewResult[], puzzles: readonly Puzzle[]) => Puzzle | undefined;
}

/** A puzzle of a round, and which one it is, counted from 1. */
export interface Step {
  puzzle: Puzzle;
  place: number;
}

/**
 * What comes next in a round. Nothing, if it is over: it has all its puzzles, or none is left. If
 * there has not been any, it is not over but cannot begin, and that is an error.
 */
export function following(
  round: Round,
  results: readonly NewResult[],
  puzzles: readonly Puzzle[],
): Step | undefined {
  const place = results.filter(isFrom(round.occasion.round)).length + 1;
  const puzzle = place <= round.length ? round.next(results, puzzles) : undefined;
  if (!puzzle && place === 1) throw new Error('There are no puzzles for this round');
  return puzzle && { puzzle, place };
}

/** Only from this rating up to that one, there are enough puzzles on strategy that suit a player. */
export const strategyRatings = { from: 1200, to: 1800 };

/** How many of the ten puzzles in a mixed round are on strategy. */
const STRATEGY = 2;

/** How much easier than their own strength a puzzle is for players who solve it in 6 of 10 cases. */
const EASIER = 400 * Math.log10(6 / 4);

/** Puzzles whose ratings are this far apart are about equally hard. */
const ALIKE = 50;

/**
 * Ten puzzles without a word about their themes beforehand: from tactics, calculation and endgame in
 * turn, and two on strategy if they suit the player. A lot decides when these two come, because a
 * fixed place would tell what they are about.
 */
export function mixedRound(id: string): Round {
  const places = Array.from({ length: 10 }, (_, place) => place);
  const drawn = places.toSorted((a, b) => lot(`${id} ${a}`) - lot(`${id} ${b}`)).slice(0, STRATEGY);
  const isMine = isFrom(id);
  return {
    occasion: { kind: 'mixed', round: id },
    length: places.length,
    next(results, puzzles) {
      const mine = results.filter(isMine);
      const fresh = untried(puzzles, results);
      const pick = (area: Area, from: readonly Puzzle[]) =>
        suitable(from.filter(isIn(area)), strengthIn(area, results).rating, id);

      if (drawn.includes(mine.length) && fresh.some(isIn('strategy'))) {
        // The rating before the round decides. Otherwise its make-up could change halfway.
        const { rating } = profileWithout(id, results).overall;
        if (rating >= strategyRatings.from && rating <= strategyRatings.to) {
          return pick('strategy', fresh);
        }
      }
      // Once all have been tried, they come again, but only once in a round.
      const left = areasOf(fresh).length > 0 ? fresh : untried(puzzles, mine);
      const area = longestAgo(areasOf(left), results);
      return area && pick(area, left);
    },
  };
}

/** The puzzles that are not among these results yet, whatever they were given for. */
export function untried(puzzles: readonly Puzzle[], results: readonly NewResult[]): Puzzle[] {
  const tried = new Set(results.map(({ puzzle }) => puzzle.id));
  return puzzles.filter(({ id }) => !tried.has(id));
}

const isIn =
  (area: Area) =>
  (puzzle: Puzzle): boolean =>
    puzzle.area === area;

/** Those of the measured areas that have puzzles here. */
const areasOf = (puzzles: readonly Puzzle[]) =>
  measuredAreas.filter((area) => puzzles.some(isIn(area)));

/** The area whose turn was the longest time ago. Practice is no turn. */
function longestAgo<A extends Area>(areas: readonly A[], results: readonly NewResult[]) {
  const latest = (area: Area) =>
    results.findLastIndex((result) => result.puzzle.area === area && measures(result));
  return areas.toSorted((a, b) => latest(a) - latest(b))[0];
}

/**
 * One of the puzzles that players of this strength solve in about 6 of 10 cases. The id of the round
 * decides which one, so that it is the same after an interruption.
 */
export function suitable(
  puzzles: readonly Puzzle[],
  strength: number,
  id: string,
): Puzzle | undefined {
  let [best, least]: [Puzzle | undefined, number] = [undefined, Infinity];
  for (const puzzle of puzzles) {
    const distance =
      Math.abs(puzzle.rating - (strength - EASIER)) + ALIKE * lot(`${id} ${puzzle.id}`);
    if (distance < least) [best, least] = [puzzle, distance];
  }
  return best;
}
