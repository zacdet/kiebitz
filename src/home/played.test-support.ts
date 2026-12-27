// For tests: rounds that were played some time ago.
import type { Area, Occasion, Result } from '../progress/result';

/** How many puzzles were solved, and out of how many. */
export type Solved = [solved: number, count: number];

/**
 * The results of a round that began at this time. All puzzles are equally hard, and in every area the
 * first ones were solved.
 */
export function playedAt(
  time: number,
  occasion: Occasion,
  areas: Partial<Record<Area, Solved>>,
  rating = 1500,
): Result[] {
  const name = 'round' in occasion ? occasion.round : 'free';
  return Object.entries(areas)
    .flatMap(([area, [solved, count]]) =>
      Array.from({ length: count }, (_, i) => ({ area: area as Area, solved: i < solved })),
    )
    .map(({ area, solved }, i) => ({
      ...occasion,
      version: 1,
      id: `${name} ${i}`,
      device: 'test',
      time: time + i,
      puzzle: { id: `${name} ${i}`, rating, deviation: 80, area },
      solved,
      duration: 5000,
    }));
}
