import { expect, test } from 'vitest';
import { Line } from '../board/line';
import { bring, broughtTo } from './brought';

test('what the review has shown is there at the address that the player goes to, and nowhere else', () => {
  const [address, other] = ['#analysis/game/0f3a/27', '#analysis/game/0f3a/28'];
  expect(broughtTo(address)).toBeUndefined();
  const shown = Line.fromStart();
  bring(address, shown);
  expect(broughtTo(address)).toBe(shown);
  expect(broughtTo(other)).toBeUndefined();
  // Only the latest counts.
  bring(other, shown);
  expect(broughtTo(address)).toBeUndefined();
});
