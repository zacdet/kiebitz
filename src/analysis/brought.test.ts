import { expect, test } from 'vitest';
import { Line } from '../board/line';
import { bring, collect } from './brought';

test('what the review has shown is there once, at the address that the player goes to', () => {
  const [address, other] = ['#analysis/game/0f3a/27', '#analysis/game/0f3a/28'];
  expect(collect(address)).toBeUndefined();
  const shown = Line.fromStart();
  bring(address, shown);
  expect(collect(other)).toBeUndefined();
  expect(collect(address)).toBe(shown);
  // Whoever comes back later has left these moves behind, like all others that are not from the game.
  expect(collect(address)).toBeUndefined();
  // Only the latest counts.
  bring(address, shown);
  bring(other, shown);
  expect(collect(address)).toBeUndefined();
});
