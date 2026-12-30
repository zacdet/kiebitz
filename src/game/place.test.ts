import { expect, test } from 'vitest';
import { analysisOf, gameIn, placeIn, reviewOf } from './place';

const place = { id: '0f3a', ply: 27 };

test('a place in a game has an address in the review, and one on the analysis board', () => {
  expect(reviewOf(place)).toBe('#games/0f3a/27');
  expect(analysisOf(place)).toBe('#analysis/game/0f3a/27');
  // The app cuts off everything up to the first slash.
  expect(placeIn('0f3a/27')).toEqual(place);
  expect(gameIn('game/0f3a/27')).toEqual(place);
});

test.each(['0f3a', '0f3a/', '0f3a/-1', '0f3a/1.5', '0f3a/1e3', '0f3a/end', '0f3a//27'])(
  'an address that names no move leads to the beginning of the game: %s',
  (part) => {
    expect(placeIn(part)).toEqual({ id: '0f3a', ply: 0 });
    expect(gameIn(`game/${part}`)).toEqual({ id: '0f3a', ply: 0 });
  },
);

test.each([undefined, '', 'game', 'r3k3/8/8/8/8/8/8/4K3_w_-_-_0_1'])(
  'on the analysis board, an address may also be about no game: %s',
  (part) => expect(gameIn(part)).toBeUndefined(),
);
