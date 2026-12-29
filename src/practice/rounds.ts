import { measuredAreas } from '../exercise/puzzle';
import type { Supply, Wish } from '../exercise/supply';
import type { PastBlunders } from '../game/past-blunders';
import type { NewResult } from '../progress/result';
import { assess, estimate, strengthIn } from '../rating/rating';
import { isFrom } from '../session/played';
import { newFirst, suitable, untried, type Round } from '../session/round';
import { belongsTo, isFor, type Exercise } from './exercises';
import type { Mistake } from './mistakes';

/** How many puzzles a player practises in one go. */
const LENGTH = 10;

/**
 * The share of its puzzles that a player should solve in an exercise. That decides how hard they are.
 * Without a hint, three of ten are solved instead of six.
 */
export const expectedShare = ({ themes }: Exercise): number => (themes ? 0.6 : 0.3);

/** Ten puzzles that belong to an exercise and suit the player. */
export function exerciseRound(exercise: Exercise, id: string): Round {
  return {
    occasion: { kind: 'exercise', round: id, exercise: exercise.key },
    length: LENGTH,
    // "pawnEndgame" and the like only name the material, which explains nothing.
    practised: exercise.themes?.filter((theme) => !theme.endsWith('Endgame')),
    next(results, supply) {
      const wish = {
        ...suitable(strengthAt(exercise, results), id, expectedShare(exercise)),
        areas: areasFor(exercise),
      };
      return newFirst(id, results, (isNew) =>
        supply.closest({
          ...wish,
          fits: (puzzle) => isNew(puzzle) && belongsTo(exercise, puzzle),
        }),
      );
    },
  };
}

/**
 * Where the puzzles of an exercise come from. A fork can also be part of a long line or of an
 * endgame. Such puzzles only help out where there are too few others.
 */
function areasFor({ area, themes }: Exercise): Wish['areas'] {
  if (area === 'strategy' || area === 'endgame') return { [area]: 0 };
  const fromAll = area === 'opening' || !themes;
  return Object.fromEntries(
    measuredAreas.map((other) => [other, fromAll || other === area ? 0 : 100]),
  );
}

/** How far the themes in one area may lie apart, as a standard deviation. */
const APART = 150;

/** From how many results of an exercise its strength comes at most. */
const LATEST = 50;

/**
 * The strength of a player at an exercise, for choosing its puzzles. It starts from the rating and
 * its area, but the results of the exercise count as well: players may be better or worse at this
 * theme, and those who begin with practice have no rating yet.
 */
function strengthAt({ key, area }: Exercise, results: readonly NewResult[]): number {
  const mine = results.filter(isFor(key));
  const { rating } = strengthIn(area, results);
  const { overall, strategy } = assess(results);
  const { error } = area === 'strategy' ? strategy : overall;
  return estimate(mine.slice(-LATEST), { rating, error: Math.hypot(error, APART) }).rating;
}

/**
 * The first ten of the mistakes that are due, in their order: the blunders, as long as they are still
 * in their games, and then the puzzles that the app knows. Nothing, if there is none of either: the
 * results may come from a newer version of the app, which has more puzzles. All are looked up before
 * the round begins, so the player is told right away how many there are. If the puzzles cannot be
 * loaded at the moment, the blunders make a round without them.
 */
export async function mistakesRound(
  due: readonly Mistake[],
  id: string,
  supply: Supply,
  games: Pick<PastBlunders, 'recall'> = { recall: async () => [] },
): Promise<Round | undefined> {
  const found = due.flatMap((mistake) => ('blunder' in mistake ? mistake.blunder : []));
  const missed = due.flatMap((mistake) => ('puzzle' in mistake ? mistake.puzzle : []));
  const blunders = await firstOf(found, LENGTH, (some) => games.recall(some));
  const left = LENGTH - blunders.length;
  const puzzles = await firstOf(missed, left, (some) =>
    Promise.all(some.map((puzzle) => supply.find(puzzle))),
  ).catch((error: unknown) => {
    if (blunders.length === 0) throw error;
    return [];
  });
  const length = blunders.length + puzzles.length;
  if (length === 0) return undefined;
  const isMine = isFrom(id);
  return {
    occasion: { kind: 'exercise', round: id, exercise: 'mistakes' },
    length,
    blunders,
    next: async (results) => puzzles.find(untried(results.filter(isMine))),
  };
}

/** The first of these that are still to be found, so many at most. It looks for a few at a time. */
async function firstOf<Wanted, Found>(
  wanted: readonly Wanted[],
  most: number,
  find: (some: readonly Wanted[]) => Promise<(Found | undefined)[]>,
): Promise<Found[]> {
  const found: Found[] = [];
  for (let from = 0; from < wanted.length && found.length < most; from += LENGTH) {
    const some = await find(wanted.slice(from, from + LENGTH));
    found.push(...some.filter((one) => one !== undefined));
  }
  return found.slice(0, most);
}
