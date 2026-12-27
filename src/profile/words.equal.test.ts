import { expect, test } from 'vitest';
import { patience, play, players, simulate } from './simulated-profile';

test('whoever is equally strong everywhere rarely gets a verdict', patience, () => {
  let wrong = 0;
  for (const { base, random } of simulate(1)) {
    const strengths = { tactics: base, calculation: base, endgame: base };
    for (const { words } of play(strengths, random)) {
      const all = Object.values(words);
      if (all.includes('strength') || all.includes('weakness')) {
        wrong++;
        break;
      }
    }
  }
  expect(wrong / players).toBeLessThanOrEqual(0.1);
});
