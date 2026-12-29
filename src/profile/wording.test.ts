import { expect, test } from 'vitest';
import de from '../i18n/de/openings';
import en from '../i18n/en/openings';
import type { Summary } from '../game/summary';
import { describeOpening } from './wording';

/** What there is to say about so many games. */
const say = (count: number, results: number[], afterwards?: { chances: number; games: number }) => {
  const [won = 0, drawn = 0, lost = 0, abandoned = 0] = results;
  const games = Array<Summary>(count);
  const since = { position: '' };
  const opening = { family: '', games, won, drawn, lost, abandoned, since, afterwards };
  const [german, english] = [de, en].map((t) => describeOpening('Its name', opening, t));
  // The first line is the same for all of them.
  return { first: [german![0], english![0]], german: german!.slice(1), english: english!.slice(1) };
};

test('says how many games there are', () => {
  expect(say(1, [1]).first).toEqual([
    ['Its name', '1 Partie'],
    ['Its name', '1 game'],
  ]);
  expect([2, 31].flatMap((count) => say(count, [count]).first)).toEqual([
    ['Its name', '2 Partien'],
    ['Its name', '2 games'],
    ['Its name', '31 Partien'],
    ['Its name', '31 games'],
  ]);
});

test('says what has come of them, and nothing about what has never happened', () => {
  expect(say(13, [6, 2, 4, 1])).toMatchObject({
    german: [['6 gewonnen, 2 remis, 4 verloren, 1 abgebrochen']],
    english: [['6 won, 2 drawn, 4 lost, 1 abandoned']],
  });
  expect(say(5, [0, 0, 5]).german).toEqual([['5 verloren']]);
});

test('says that fewer than five games do not say much', () => {
  expect(say(4, [1, 0, 3], { chances: 40, games: 3 })).toMatchObject({
    german: [['1 gewonnen, 3 verloren', 'sagt noch wenig'], ['danach im Schnitt etwas schlechter']],
    english: [['1 won, 3 lost', 'says little so far'], ['afterwards slightly worse on average']],
  });
  // Of the others, nobody knows how the player stood.
  expect(say(5, [5], { chances: 60, games: 4 }).german).toEqual([
    ['5 gewonnen'],
    ['danach im Schnitt etwas besser', 'sagt noch wenig'],
  ]);
  expect(say(5, [5], { chances: 60, games: 5 }).german).toEqual([
    ['5 gewonnen'],
    ['danach im Schnitt etwas besser'],
  ]);
});

test('one game has no average', () => {
  const { german, english } = say(1, [1], { chances: 60, games: 1 });
  expect([german[1], english[1]]).toEqual([
    ['danach etwas besser'],
    ['afterwards slightly better'],
  ]);
});

// The limits are those of the analysis board.
test.each([
  [100, 'auf Gewinn', 'winning'],
  [75, 'auf Gewinn', 'winning'],
  [74.9, 'besser', 'better'],
  [65, 'besser', 'better'],
  [64.9, 'etwas besser', 'slightly better'],
  [55, 'etwas besser', 'slightly better'],
  [54.9, 'ausgeglichen', 'equal'],
  [50, 'ausgeglichen', 'equal'],
  [45.1, 'ausgeglichen', 'equal'],
  [45, 'etwas schlechter', 'slightly worse'],
  [35.1, 'etwas schlechter', 'slightly worse'],
  [35, 'schlechter', 'worse'],
  [25.1, 'schlechter', 'worse'],
  [25, 'auf Verlust', 'losing'],
  [0, 'auf Verlust', 'losing'],
])('with winning chances of %d, the player was %s', (chances, german, english) => {
  const said = say(9, [9], { chances, games: 9 });
  expect(said.german[1]).toEqual([`danach im Schnitt ${german}`]);
  expect(said.english[1]).toEqual([`afterwards ${english} on average`]);
});
