import { describe, expect, test } from 'vitest';
import written from './cases.json';
import { foundIn, lineOf, sides, type Case } from './cases.test-support';
import { review } from './review';

// What Lichess says about these games, after what its engine has found. `pnpm review:cases` asks for
// it again.
const cases = written as Case[];

describe.each(cases)('about $game, the app says the same as Lichess:', (one) => {
  const says = review(lineOf(one), foundIn(one));

  test('where the phases begin', () => {
    expect(says.phases).toEqual(one.phases);
  });

  test.each(sides)('how many moves of %s were wrong', (side) => {
    const { inaccuracies, mistakes, blunders } = one[side];
    expect(says.counters[side]).toEqual({
      inaccuracy: inaccuracies,
      mistake: mistakes,
      blunder: blunders,
    });
  });

  test.each(sides)('how accurate %s was, in the whole game and in every phase', (side) => {
    const [ours, theirs] = [says.accuracy[side], one[side].accuracy];
    expect(Object.keys(ours).sort()).toEqual(Object.keys(theirs).sort());
    // Lichess rounds.
    for (const [part, accuracy] of Object.entries(theirs)) {
      expect(Math.abs(ours[part as keyof typeof ours]! - accuracy), part).toBeLessThan(0.52);
    }
  });
});
