import { measuredAreas, type Puzzle } from '../exercise/puzzle';
import type { Supply, Wish } from '../exercise/supply';
import type { NewResult } from '../progress/result';
import { assess, estimate, strengthIn } from '../rating/rating';
import { isFrom } from '../session/played';
import { newFirst, suitable, untried, type Round } from '../session/round';
import { belongsTo, isFor, type Exercise } from './exercises';

/** How many puzzles a player practises in one go. */
const LENGTH = 10;

/**
 * How many of the puzzles in a round of this exercise a player should solve. That decides how hard
 * they are. Without a hint, three of ten are solved instead of six.
 */
export const expectedIn = ({ themes }: Exercise): number => LENGTH * (themes ? 0.6 : 0.3);

/** Ten puzzles that belong to an exercise and suit the player. */
export function exerciseRound(exercise: Exercise, id: string): Round {
  return {
    occasion: { kind: 'exercise', round: id, exercise: exercise.key },
    length: LENGTH,
    // "pawnEndgame" and the like only name the material, which explains nothing.
    practised: exercise.themes?.filter((theme) => !theme.endsWith('Endgame')),
    next(results, supply) {
      const wish = {
        ...suitable(strengthAt(exercise, results), id, expectedIn(exercise) / LENGTH),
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
 * The first ten puzzles of the list "Your mistakes" that the app knows, in this order. Nothing, if
 * it knows none of them: the results may come from a newer version of the app, which has more. All
 * are looked up before the round begins, so the player is told right away how many there are.
 */
export async function mistakesRound(
  due: readonly NewResult['puzzle'][],
  id: string,
  supply: Supply,
): Promise<Round | undefined> {
  const known: Puzzle[] = [];
  for (let from = 0; from < due.length && known.length < LENGTH; from += LENGTH) {
    const found = due.slice(from, from + LENGTH).map((mistake) => supply.find(mistake));
    known.push(...(await Promise.all(found)).filter((puzzle) => puzzle !== undefined));
  }
  if (known.length === 0) return undefined;
  const puzzles = known.slice(0, LENGTH);
  const isMine = isFrom(id);
  return {
    occasion: { kind: 'exercise', round: id, exercise: 'mistakes' },
    length: puzzles.length,
    next: async (results) => puzzles.find(untried(results.filter(isMine))),
  };
}
