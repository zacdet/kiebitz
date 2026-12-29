import { measuredAreas, type Puzzle } from '../exercise/puzzle';
import type { Supply, Wish } from '../exercise/supply';
import type { PastBlunder } from '../game/blunders';
import type { Attempt } from '../game/entry';
import type { Area, NewResult, Occasion } from '../progress/result';
import { measures, strengthIn, type Known } from '../rating/rating';
import { lot } from './lot';
import { firstAttempts, isFrom, profileWithout } from './played';

/** What a player does in one go. Only the placement test may go on another day. */
export interface Round {
  /** What its puzzles are given for. It goes into every result and contains the id of the round. */
  occasion: Exclude<Occasion, { kind: 'free' }>;
  /** How many puzzles it has. A blunder counts like one. */
  length: number;
  /**
   * The themes that the player practises in it, as far as they explain anything. After a puzzle,
   * the app names one of these before any other.
   */
  practised?: readonly string[];
  /** The blunders of the player that come before the puzzles, in this order. */
  blunders?: readonly PastBlunder[];
  /**
   * The next puzzle, or nothing if none is left. `following` ends the round when it has all its
   * puzzles, so this does not have to. It depends only on the results so far, in the order in which
   * they happened, on the puzzles there are and on the occasion, which is in all its results. So a
   * round that was interrupted goes on with the same puzzle.
   */
  next: (results: readonly NewResult[], supply: Supply) => Promise<Puzzle | undefined>;
}

/** A puzzle of a round, or a blunder that comes again, and which one it is, counted from 1. */
export type Step = { place: number } & ({ puzzle: Puzzle } | { blunder: PastBlunder });

/**
 * What comes next in a round. Nothing, if it is over: it has all its puzzles, or none is left. If
 * there has not been any, it is not over but cannot begin, and that is an error. What the player has
 * done at blunders counts here, but nobody else gets to see it: it is no result.
 */
export async function following(
  round: Round,
  results: readonly NewResult[],
  supply: Supply,
  atBlunders: readonly Attempt[] = [],
): Promise<Step | undefined> {
  const attempts = firstAttempts(results);
  const isMine = isFrom(round.occasion.round);
  const tried = atBlunders.filter(isMine).length;
  const place = tried + attempts.filter(isMine).length + 1;
  const blunder = round.blunders?.[tried];
  if (blunder) return { blunder, place };
  const puzzle = place <= round.length ? await round.next(attempts, supply) : undefined;
  if (!puzzle && place === 1) throw new Error('There are no puzzles for this round');
  return puzzle && { puzzle, place };
}

/** Only from this rating up to that one, there are enough puzzles on strategy that suit a player. */
export const strategyRatings = { from: 1200, to: 1800 };

/** How the puzzles on strategy miss a player with this rating as it is shown, if they do. */
export function strategyMisfit(rating: number): 'hard' | 'easy' | undefined {
  const shown = Math.round(rating);
  if (shown < strategyRatings.from) return 'hard';
  if (shown > strategyRatings.to) return 'easy';
  return undefined;
}

/** How many of the ten puzzles in a mixed round are on strategy. */
const STRATEGY = 2;

/**
 * Ten puzzles without a word about their themes beforehand: from tactics, calculation and endgame in
 * turn, and two on strategy if they suit the player. A lot decides when these two come, because a
 * fixed place would tell what they are about.
 */
export function mixedRound(id: string): Round {
  const places = Array.from({ length: 10 }, (_, place) => place);
  const drawn = places.toSorted((a, b) => lot(`${id} ${a}`) - lot(`${id} ${b}`)).slice(0, STRATEGY);
  return {
    occasion: { kind: 'mixed', round: id },
    length: places.length,
    async next(results, supply) {
      if (drawn.includes(results.filter(isFrom(id)).length)) {
        // The rating before the round decides. Otherwise its make-up could change halfway.
        if (!strategyMisfit(profileWithout(id, results).overall.rating)) {
          const puzzle = await closestIn('strategy', id, results, supply, untried(results));
          if (puzzle) return puzzle;
        }
      }
      return nextInTurn(id, results, supply);
    },
  };
}

/**
 * The next puzzle that measures, for the round with this id: from tactics, calculation and endgame
 * in turn. An area that has none left leaves its turn to the others. `start` is what is known about
 * the player besides the results.
 */
export function nextInTurn(
  id: string,
  results: readonly NewResult[],
  supply: Supply,
  start?: Known,
): Promise<Puzzle | undefined> {
  return newFirst(id, results, async (isNew) => {
    for (const area of inTurn(id, results)) {
      const puzzle = await closestIn(area, id, results, supply, isNew, start);
      if (puzzle) return puzzle;
    }
    return undefined;
  });
}

/** Out of the puzzles of this area that fit, the one that suits the player best. */
function closestIn(
  area: Area,
  id: string,
  results: readonly NewResult[],
  supply: Supply,
  fits: Wish['fits'],
  start?: Known,
): Promise<Puzzle | undefined> {
  return supply.closest({
    ...suitable(strengthIn(area, results, start).rating, id),
    areas: { [area]: 0 },
    fits,
  });
}

/** Whether a puzzle is not among these results yet, whatever it was given for. */
export function untried(results: readonly NewResult[]): (puzzle: Pick<Puzzle, 'id'>) => boolean {
  const tried = new Set(results.map(({ puzzle }) => puzzle.id));
  return ({ id }) => !tried.has(id);
}

/**
 * Looks for a puzzle the player has not tried yet. Once all have been tried, they come again, but
 * only once in the round with this id.
 */
export async function newFirst(
  id: string,
  results: readonly NewResult[],
  look: (isNew: Wish['fits']) => Promise<Puzzle | undefined>,
): Promise<Puzzle | undefined> {
  return (await look(untried(results))) ?? look(untried(results.filter(isFrom(id))));
}

/**
 * The areas that measure, first the one with the fewest puzzles in the round with this id. Between
 * equal ones, the other rounds decide: first the one whose turn was the longest time ago there.
 * Practice is no turn. Inside the round only the numbers count, because the order may be wrong:
 * results from a clock that was ahead stay the last ones, whatever comes after them.
 */
function inTurn(id: string, results: readonly NewResult[]) {
  const isOwn = isFrom(id);
  const count = (area: Area) =>
    results.filter((result) => result.puzzle.area === area && isOwn(result)).length;
  const latest = (area: Area) =>
    results.findLastIndex(
      (result) => result.puzzle.area === area && measures(result) && !isOwn(result),
    );
  return measuredAreas.toSorted((a, b) => count(a) - count(b) || latest(a) - latest(b));
}

/**
 * What to look for so that players of this strength solve the puzzle in about 6 of 10 cases, or in
 * another share of them. The id of the round draws between those that are about equally hard, so
 * that it is the same one after an interruption.
 */
export function suitable(
  strength: number,
  id: string,
  solved = 0.6,
): Pick<Wish, 'rating' | 'draw'> {
  return {
    rating: strength - 400 * Math.log10(solved / (1 - solved)),
    draw: (puzzle) => lot(`${id} ${puzzle.id}`),
  };
}
