import { expect, test } from 'vitest';
import { measuredAreas } from '../exercise/puzzle';
import { normal } from '../rating/simulated-player';
import { patience, play, players, simulate } from './simulated-profile';

test('the first tendency nearly always points in the right direction', patience, () => {
  let [said, right] = [0, 0];
  for (const { base, random } of simulate(4)) {
    // That is how far the areas of one player are assumed to lie apart.
    const strength = () => base + 65 * normal(random);
    const strengths = { tactics: strength(), calculation: strength(), endgame: strength() };
    const average = (strengths.tactics + strengths.calculation + strengths.endgame) / 3;
    for (const { words } of play(strengths, random)) {
      const first = measuredAreas.filter((area) => words[area]);
      if (first.length === 0) continue;
      said++;
      // If there are two at once, both have to be right.
      const isRight = first.every((area) => {
        const isAbove = words[area] === 'probablyStronger' || words[area] === 'strength';
        return isAbove === strengths[area] > average;
      });
      if (isRight) right++;
      break;
    }
  }
  expect(right / said).toBeGreaterThanOrEqual(0.9);
  // Otherwise that would be easy.
  expect(said / players).toBeGreaterThan(0.5);
});
