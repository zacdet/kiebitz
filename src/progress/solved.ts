import type { Result } from './result';

/** How often a puzzle was solved, today and in total. The day is the one where the player is. */
export function countSolved(results: readonly Pick<Result, 'solved' | 'time'>[], now: Date) {
  const day = now.toDateString();
  const solved = results.filter(({ solved }) => solved);
  const today = solved.filter(({ time }) => new Date(time).toDateString() === day);
  return { today: today.length, total: solved.length };
}
