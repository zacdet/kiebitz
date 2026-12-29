import { describe, expect, test } from 'vitest';
import de from '../i18n/de/review';
import en from '../i18n/en/review';
import deNames from '../i18n/de/why';
import enNames from '../i18n/en/why';
import type { Review } from './review';
import { asPercent, describeCurve, describePosition } from './wording';

const german = { t: de, names: deNames, percent: asPercent('de') };
const english = { t: en, names: enNames, percent: asPercent('en') };

/** Three half-moves. Black has thrown away half of the chances with the second one. */
const after = (phases: Review['phases']) => ({ chances: [51, 50, 75, 74.6], phases });

describe('whoever cannot see the curve hears', () => {
  test('how good it was after every phase, for the side of the player', () => {
    const game = after({ middlegame: 1, endgame: 2 });
    expect(describeCurve(game, 'white', german)).toBe(
      'Deine Gewinnchance: nach der Eröffnung 50 %, nach dem Mittelspiel 75 %, am Ende 75 %',
    );
    expect(describeCurve(game, 'black', english)).toBe(
      'Your winning chances: after the opening 50%, after the middlegame 25%, at the end 25%',
    );
  });

  test('nothing about a phase that the game has not got to, or that has come before it', () => {
    expect(describeCurve(after({}), 'white', english)).toBe('Your winning chances: at the end 75%');
    expect(describeCurve(after({ endgame: 2 }), 'white', english)).toBe(
      'Your winning chances: after the opening 75%, at the end 75%',
    );
    expect(describeCurve(after({ endgame: 0 }), 'white', english)).toBe(
      'Your winning chances: at the end 75%',
    );
  });

  test('only what the engine has found so far', () => {
    const game = { chances: [50, undefined, undefined], phases: { middlegame: 1 } };
    expect(describeCurve(game, 'white', english)).toBe('Your winning chances');
  });
});

test('a position has a phase, and winning chances as soon as they are known', () => {
  const game = { chances: [50, 40, undefined], phases: { middlegame: 1 } };
  const describe = (ply: number, side: 'white' | 'black', words: typeof german | typeof english) =>
    describePosition(game, ply, side, words);
  expect(describe(0, 'white', german)).toBe('Eröffnung, Gewinnchance 50 %');
  expect(describe(1, 'black', german)).toBe('Mittelspiel, Gewinnchance 60 %');
  expect(describe(1, 'white', english)).toBe('Middlegame, Winning chances 40%');
  expect(describe(2, 'white', english)).toBe('Middlegame');
});
