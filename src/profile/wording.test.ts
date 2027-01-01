import { expect, test } from 'vitest';
import de from '../i18n/de/openings';
import en from '../i18n/en/openings';
import type { Summary } from '../game/summary';
import { describeOpening } from './wording';

/** What there is to say about so many games. */
const say = (count: number, results: number[], afterwards?: { chances: number; games: number }) => {
  const [won = 0, drawn = 0, lost = 0, abandoned = 0] = results;
  const opening = { games: Array<Summary>(count), won, drawn, lost, abandoned, afterwards };
  const [german, english] = [de, en].map((t) => describeOpening(opening, t));
  return { german: german!, english: english! };
};

test('says how many games there are', () => {
  const counts = [1, 2, 31].map((count) => say(count, [count]));
  expect(counts.map(({ german }) => german.aside)).toEqual(['1 Partie', '2 Partien', '31 Partien']);
  expect(counts.map(({ english }) => english.aside)).toEqual(['1 game', '2 games', '31 games']);
});

test('says what has come of them, and nothing about what has never happened', () => {
  const { german, english } = say(13, [6, 2, 4, 1]);
  expect(german.small).toBe('6 gewonnen, 2 remis, 4 verloren, 1 abgebrochen');
  expect(english.small).toBe('6 won, 2 drawn, 4 lost, 1 abandoned');
  expect(say(5, [0, 0, 5]).german.small).toBe('5 verloren');
});

test('says that fewer than five games do not say much', () => {
  const few = say(4, [1, 0, 3], { chances: 40, games: 3 });
  expect(few.german.small).toBe(
    '1 gewonnen, 3 verloren · sagt noch wenig · danach im Schnitt etwas schlechter',
  );
  expect(few.english.small).toBe(
    '1 won, 3 lost · says little so far · afterwards slightly worse on average',
  );
  // Of the others, nobody knows how the player stood.
  expect(say(5, [5], { chances: 60, games: 4 }).german.small).toBe(
    '5 gewonnen · danach im Schnitt etwas besser · sagt noch wenig',
  );
  expect(say(5, [5], { chances: 60, games: 5 }).german.small).toBe(
    '5 gewonnen · danach im Schnitt etwas besser',
  );
});

test('one game has no average', () => {
  const { german, english } = say(1, [1], { chances: 60, games: 1 });
  expect(german.small).toMatch(/ · danach etwas besser$/);
  expect(english.small).toMatch(/ · afterwards slightly better$/);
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
  expect(said.german.small).toBe(`9 gewonnen · danach im Schnitt ${german}`);
  expect(said.english.small).toBe(`9 won · afterwards ${english} on average`);
});
