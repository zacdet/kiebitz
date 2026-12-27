// For tests: puzzles that need no fetching.
import type { Puzzle } from './puzzle';
import { Supply, type PackFile } from './supply';

/** Files like those of the app: one for every area and every hundred points of rating. */
export function filesOf(puzzles: readonly Puzzle[]): PackFile[] {
  const files = Map.groupBy(
    puzzles,
    ({ area, rating }) => `${area} ${Math.floor(rating / 100) * 100}`,
  );
  return [...files].map(([name, puzzles]) => ({
    area: puzzles[0]!.area,
    from: Number(name.split(' ')[1]),
    load: () => Promise.resolve(puzzles),
  }));
}

export const supplyOf = (puzzles: readonly Puzzle[]) => new Supply(filesOf(puzzles));
