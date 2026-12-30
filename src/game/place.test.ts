import { expect, test } from 'vitest';
import { analysisOf, gameIn, originOf, placeIn, reviewOf } from './place';

const place = { id: '0f3a', ply: 27 };

test('a place in a game has an address in the review, and one on the analysis board', () => {
  expect(reviewOf(place)).toBe('#games/0f3a/27');
  expect(analysisOf(place)).toBe('#analysis/game/0f3a/27');
  // The app cuts off everything up to the first slash.
  expect(placeIn('0f3a/27')).toEqual(place);
  expect(gameIn('game/0f3a/27')).toEqual(place);
});

test.each([
  [['#games', '#play'], '#play'],
  [['#play', '#games'], '#games'],
  [['#games', '#read-in'], '#read-in'],
  [['#profile', '#profile/white/Dutch'], '#profile/white/Dutch'],
  // Between a review and the analysis board, the player may go back and forth.
  [['#read-in', '#games/0f3a', '#analysis/game/0f3a/27'], '#read-in'],
  [['#read-in', '#games/0f3a', '#games'], '#games'],
  // Nothing on these pages leads to a game, so the player has come back with the browser.
  [['#read-in', '#games/0f3a', '#practice'], '#read-in'],
  [['#read-in', '#games/0f3a/27', '#start', '#practice/zugzwang'], '#read-in'],
  [['#profile/white/Dutch', '#games/0f3a', '#profile'], '#profile/white/Dutch'],
  // There is a link to the game that has just ended, and that was another one or none.
  [['#read-in', '#games/0f3a', '#play'], '#read-in'],
  [['#read-in', '#games/0f3a/27', '#play'], '#read-in'],
  [['#read-in', '#games/0f3a77', '#play'], '#play'],
  // This one was not over yet when the player looked at it, and then they have gone on with it.
  [['#games', '#games/0f3a', '#play'], '#games'],
  [['#games', '#games/0f3a', '#read-in', '#play'], '#play'],
  // Somebody has opened the app with this address, or with none.
  [[''], '#games'],
  [[], '#games'],
])('from a game, the way back leads to where the player has come from: %j', (visited, origin) => {
  expect(originOf(visited, place.id)).toBe(origin);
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
