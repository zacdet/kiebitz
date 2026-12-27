import { expect, test } from 'vitest';
import { measuredAreas } from '../exercise/puzzle';
import { assess } from '../rating/rating';
import { barsOf } from './bars';
import { play, simulate } from './simulated-profile';

test('the simulation says what the app would say about all the results', () => {
  const said = new Set<string>();
  for (const { player, base, random } of simulate(5)) {
    if (player === 6) break;
    let rounds = 0;
    for (const { words, results } of play(
      { tactics: base + 150, calculation: base, endgame: base - 150 },
      random,
    )) {
      rounds++;
      expect(results).toHaveLength(12 + 8 * rounds);
      const bars = barsOf(assess(results));
      for (const area of measuredAreas) {
        expect(words[area], `${player}, ${rounds}`).toBe(bars[area].word);
        said.add(`${words[area]}`);
      }
    }
    // The test and 73 rounds
    expect(rounds).toBe(74);
  }
  expect(said.size, 'all words, and none').toBe(5);
});
