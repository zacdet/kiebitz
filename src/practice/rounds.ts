import { measuredAreas, type Puzzle } from '../exercise/puzzle';
import type { Wish } from '../exercise/supply';
import type { NewResult } from '../progress/result';
import { assess, estimate, strengthIn } from '../rating/rating';
import { isFrom } from '../session/played';
import { suitable, untried, type Round } from '../session/round';
import { belongsTo, type Exercise } from './exercises';

/** How many puzzles a player practises in one go. */
const LENGTH = 10;

/** Ten puzzles that belong to an exercise and suit the player. */
export function exerciseRound(exercise: Exercise, id: string): Round {
  const isMine = isFrom(id);
  // Without a hint, three of ten are solved instead of six.
  const solved = exercise.themes ? 0.6 : 0.3;
  return {
    occasion: { kind: 'exercise', round: id, exercise: exercise.key },
    length: LENGTH,
    async next(results, supply) {
      const wish = {
        ...suitable(strengthAt(exercise, results), id, solved),
        areas: areasFor(exercise),
      };
      // Once all have been tried, they come again, but only once in a round.
      for (const tried of [results, results.filter(isMine)]) {
        const isNew = untried(tried);
        const fits = (puzzle: Puzzle) => isNew(puzzle) && belongsTo(exercise, puzzle);
        const puzzle = await supply.closest({ ...wish, fits });
        if (puzzle) return puzzle;
      }
      return undefined;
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
  const mine = results.filter((result) => result.kind === 'exercise' && result.exercise === key);
  const { rating } = strengthIn(area, results);
  const { overall, strategy } = assess(results);
  const { error } = area === 'strategy' ? strategy : overall;
  return estimate(mine.slice(-LATEST), { rating, error: Math.hypot(error, APART) }).rating;
}

/**
 * Puzzles from the list "Your mistakes", in this order. The list has to be the same for the whole
 * round, so it is made before. Puzzles that the app does not know are left out.
 */
export function mistakesRound(due: readonly NewResult['puzzle'][], id: string): Round {
  const isMine = isFrom(id);
  return {
    occasion: { kind: 'exercise', round: id, exercise: 'mistakes' },
    length: Math.min(LENGTH, due.length),
    async next(results, supply) {
      const isLeft = untried(results.filter(isMine));
      for (const mistake of due.filter(isLeft)) {
        const puzzle = await supply.find(mistake);
        if (puzzle) return puzzle;
      }
      return undefined;
    },
  };
}
