import { expect, test } from 'vitest';
import { measuredAreas } from '../exercise/puzzle';
import deHome from '../i18n/de/home';
import dePractice from '../i18n/de/practice';
import enHome from '../i18n/en/home';
import enPractice from '../i18n/en/practice';
import { exercises } from '../practice/exercises';
import { isCompared } from '../profile/bars';
import type { Suggestion } from './suggestion';
import { wordingFor } from './wording';

const german = (suggestion: Suggestion) => wordingFor(suggestion, deHome, dePractice);
const english = (suggestion: Suggestion) => wordingFor(suggestion, enHome, enPractice);

const compared = exercises.filter(({ area }) => isCompared(area));

/** Everything the app can suggest. */
const all: Suggestion[] = [
  { kind: 'test' },
  { kind: 'test', left: 19 },
  { kind: 'test', left: 1 },
  { kind: 'mixed' },
  { kind: 'mistakes', due: 50 },
  ...compared.flatMap(({ key, area }): Suggestion[] => [
    { kind: 'exercise', exercise: key, area, why: 'looksWeakest' },
    { kind: 'exercise', exercise: key, area, why: 'probablyWeaker' },
    { kind: 'exercise', exercise: key, area, why: 'weakness' },
    ...measuredAreas
      .filter((from) => from !== area)
      .map((from) => ({ kind: 'exercise', exercise: key, area, why: 'change', from }) as const),
  ]),
  ...exercises
    .filter(({ area }) => area === 'tactics')
    .map(
      ({ key, area }) => ({ kind: 'exercise', exercise: key, area, why: 'fewResults' }) as const,
    ),
  ...exercises
    .filter(({ area }) => area === 'strategy')
    .map(({ key, area }) => ({ kind: 'exercise', exercise: key, area, why: 'strategy' }) as const),
];

test('the button names the round and leads to it', () => {
  const round = (suggestion: Suggestion) => {
    const { name, address } = german(suggestion);
    return [name, address];
  };
  expect(round({ kind: 'test' })).toEqual(['Test beginnen', '#test']);
  expect(round({ kind: 'test', left: 13 })).toEqual(['Test fortsetzen', '#test']);
  expect(round({ kind: 'mixed' })).toEqual(['Gemischte Runde', '#mixed']);
  expect(round({ kind: 'mistakes', due: 5 })).toEqual(['Deine Fehler', '#practice/mistakes']);
  expect(
    round({ kind: 'exercise', exercise: 'rookEndgames', area: 'endgame', why: 'weakness' }),
  ).toEqual(['Endspiel: Turm', '#practice/rookEndgames']);
});

test.each<[Suggestion, string, string]>([
  [
    { kind: 'test' },
    '20 Aufgaben zeigen dir, wo du stehst.',
    '20 puzzles show you where you stand.',
  ],
  [
    { kind: 'test', left: 13 },
    'Noch 13 Aufgaben, dann weißt du, wo du stehst.',
    '13 more puzzles, and you know where you stand.',
  ],
  [
    { kind: 'test', left: 1 },
    'Noch eine Aufgabe, dann weißt du, wo du stehst.',
    'One more puzzle, and you know where you stand.',
  ],
  [
    { kind: 'mixed' },
    'Nach dem Üben zeigt eine gemischte Runde, wo du stehst.',
    'After practice, a mixed round shows where you stand.',
  ],
  [
    { kind: 'mistakes', due: 7 },
    '7 Aufgaben, die du nicht gelöst hast, sind wieder dran.',
    '7 puzzles that you have missed are due again.',
  ],
])('why it is $0', (suggestion, inGerman, inEnglish) => {
  expect(german(suggestion).why).toBe(inGerman);
  expect(english(suggestion).why).toBe(inEnglish);
});

test('why it is an exercise', () => {
  const sentences = (why: Partial<Suggestion>) => {
    const suggestion = { kind: 'exercise', exercise: 'pawnEndgames', area: 'endgame', ...why };
    return [german(suggestion as Suggestion).why, english(suggestion as Suggestion).why];
  };
  expect(sentences({ why: 'looksWeakest' })).toEqual([
    'Endspiel ist vermutlich dein schwächster Bereich.',
    'Endgame may be your weakest area.',
  ]);
  expect(sentences({ why: 'probablyWeaker' })).toEqual([
    'Endspiel ist wahrscheinlich dein schwächster Bereich.',
    'Endgame is probably your weakest area.',
  ]);
  expect(sentences({ why: 'weakness' })).toEqual([
    'Endspiel ist deine Schwäche.',
    'Endgame is your weakness.',
  ]);
  // This is about the area that takes a break, and calls nothing weak.
  expect(sentences({ why: 'change', from: 'calculation' })).toEqual([
    'Rechnen lief zuletzt gut, jetzt ist etwas anderes dran.',
    'Calculation went well lately, so now it is something else.',
  ]);
  expect(sentences({ why: 'fewResults', area: 'tactics' })).toEqual([
    'Bis du mehr gespielt hast, ist Taktik ein guter Anfang.',
    'Until you have played more, tactics are a good start.',
  ]);
  expect(sentences({ why: 'strategy', area: 'strategy' })).toEqual([
    'Damit Strategie bei dir nicht zu kurz kommt, ist sie dran.',
    'It is time for strategy, so that you do not neglect it.',
  ]);
});

test('no sentence has more than 12 words, and none has a gap', () => {
  for (const suggestion of all) {
    for (const { name, why } of [german(suggestion), english(suggestion)]) {
      expect(why.split(/\s+/).length, why).toBeLessThanOrEqual(12);
      expect(`${name} ${why}`).not.toMatch(/[{}]|undefined/);
    }
  }
});
