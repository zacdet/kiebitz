import { expect, test } from 'vitest';
import type { Entry } from '../game/entry';
import { begin, finished, kept, play, readIn } from '../game/game.test-support';
import { fromLichess } from '../game/pgn.test-support';
import { summarize } from '../game/summary';
import de from '../i18n/de/elo';
import en from '../i18n/en/elo';
import { describeCounting, describeElo } from './elo-wording';

/** An Elo whose range reaches this far to either side. */
const known = (elo: number, range: number, count = 12) => ({
  elo,
  error: range / 1.96,
  count,
});

test.each([
  [known(1148, 148), '1150', 'wahrscheinlich zwischen 1000 und 1300, aus 12 Partien'],
  [known(1004, 494, 1), '1000', 'wahrscheinlich zwischen 510 und 1500, aus einer Partie'],
  [known(1960, 104, 49), '1960', 'wahrscheinlich zwischen 1860 und 2060, aus 49 Partien'],
  [known(1960, 104, 50), '1960', 'wahrscheinlich zwischen 1860 und 2060, aus deinen letzten 50 Partien'], // prettier-ignore
  // Nobody can do anything with a number near zero, or below it.
  [known(400, 306), '400', 'wahrscheinlich höchstens 710, aus 12 Partien'],
  [known(95, 300), '100', 'wahrscheinlich höchstens 400, aus 12 Partien'],
  [known(94, 300), 'unter 100', 'wahrscheinlich höchstens 390, aus 12 Partien'],
  [known(-300, 200), 'unter 100', 'aus 12 Partien'],
  [known(600, 500), '600', 'wahrscheinlich zwischen 100 und 1100, aus 12 Partien'],
  // Nobody has measured anything above the strongest opponent.
  [known(2900, 500), '2900', 'wahrscheinlich mindestens 2400, aus 12 Partien'],
  [known(3244, 400), '3240', 'wahrscheinlich mindestens 2840, aus 12 Partien'],
  [known(3245, 400), 'über 3240', 'wahrscheinlich mindestens 2850, aus 12 Partien'],
  [known(3700, 200), 'über 3240', 'aus 12 Partien'],
  [known(2740, 500), '2740', 'wahrscheinlich zwischen 2240 und 3240, aus 12 Partien'],
])('an Elo in words: %o', (elo, number, origin) => {
  expect(describeElo(elo, de)).toEqual({
    number,
    about: `${origin}. Sie gilt nur gegen diesen Computer und ist keine Vereinszahl.`,
  });
});

test('the same in English', () => {
  expect(describeElo(known(1148, 148), en)).toEqual({
    number: '1150',
    about:
      'probably between 1000 and 1300, from 12 games. ' +
      'It only holds against this computer and is no club rating.',
  });
  expect(describeElo(known(-300, 450, 1), en)).toEqual({
    number: 'below 100',
    about:
      'probably 150 at most, from one game. ' +
      'It only holds against this computer and is no club rating.',
  });
});

const abandoned: Entry = { kind: 'end', by: 'abandoned' };

test.each([
  [play(begin('white', { opponent: { number: 1, version: 1 } }), 'e2e4').resign(), de.counts],
  [play(begin('white'), 'e2e4').resign(), 'Zählt nicht: Stärke des Gegners unbekannt'],
  [begin('white', { opponent: { number: 1, version: 1 } }), 'Zählt erst, wenn sie zu Ende ist'],
])('beside a game, it says whether it counts, and if not, why: %#', (game, words) => {
  expect(describeCounting(summarize(kept('any', game.entries)), de)).toEqual([words]);
});

test('an abandoned game says so', () => {
  const { entries } = begin('white', { opponent: { number: 1, version: 1 } });
  const games = summarize(kept('any', [...entries, abandoned]));
  expect(describeCounting(games, de)).toEqual(['Zählt nicht: abgebrochen']);
});

test('a game whose date lies in the future says so', () => {
  const { entries } = finished(1, true, 1);
  const games = summarize(kept('any', entries, Date.now() + 60_000));
  expect(describeCounting(games, de)).toEqual(['Zählt nicht: Datum liegt in der Zukunft']);
  expect(describeCounting(games, en)).toEqual(['Does not count: its date lies in the future']);
});

test('a game from a file says so', () => {
  const games = summarize(kept('any', readIn(fromLichess, 'black')));
  expect(describeCounting(games, de)).toEqual(['Zählt nicht: eingelesen']);
  expect(describeCounting(games, en)).toEqual(['Does not count: read in from a file']);
});

test('a game that others have replaced says so', () => {
  const { entries } = finished(1, true, 1);
  const games = Array.from({ length: 51 }, (_, i) => summarize(kept(`g${i}`, entries))).flat();
  expect(describeCounting(games, de).slice(48)).toEqual([
    'Zählt für die Elo',
    'Zählt für die Elo',
    'Zählt nicht mehr: nur die letzten 50 zählen',
  ]);
  expect(describeCounting(games, en).at(-1)).toBe('No longer counts: only the latest 50 do');
});
