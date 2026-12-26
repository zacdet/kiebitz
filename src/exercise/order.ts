/** How far apart the ratings of puzzles in the same step of difficulty can be. */
const STEP = 200;

/**
 * The order in which to show puzzles: one from each step of difficulty, from easy to hard, then
 * the same again with others. Chance decides which puzzle of a step comes first.
 */
export function fromEasyToHard<P extends { rating: number }>(puzzles: readonly P[]): P[] {
  const sizes = new Map<number, number>();
  return puzzles
    .map((puzzle) => ({ puzzle, lot: Math.random() }))
    .sort((a, b) => a.lot - b.lot)
    .map(({ puzzle }) => {
      const step = Math.floor(puzzle.rating / STEP);
      const climb = sizes.get(step) ?? 0;
      sizes.set(step, climb + 1);
      return { puzzle, climb, step };
    })
    .sort((a, b) => a.climb - b.climb || a.step - b.step)
    .map(({ puzzle }) => puzzle);
}
