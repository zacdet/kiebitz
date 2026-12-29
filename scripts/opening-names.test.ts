import { expect, test } from 'vitest';
import { germanNames, namedPositions } from './opening-names';
import type { Row } from './parquet';

/** A part of the collection. */
const part = (...rows: string[]) => ['eco\tname\tpgn', ...rows, ''].join('\n');

test('a name belongs to the position that its moves lead to', () => {
  expect(
    namedPositions([
      part("B00\tKing's Pawn Game\t1. e4"),
      part('B01\tScandinavian Defense: Main Line\t1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5'),
    ]),
  ).toEqual(
    new Map([
      ['rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -', "King's Pawn Game"],
      [
        'rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq -',
        'Scandinavian Defense: Main Line',
      ],
    ]),
  );
});

test('a pawn that nobody can take in passing makes no difference', () => {
  // After the last move a pawn has just gone two squares, once with a black one next to it.
  const [free, beside] = [
    ...namedPositions([
      part(
        'C00\tFrench Defense: Normal Variation\t1. e4 e6 2. d4',
        'C02\tFrench Defense: Advance Variation\t1. e4 e6 2. d4 d5 3. e5 f5',
      ),
    ]).keys(),
  ];
  expect(free).toMatch(/ KQkq -$/);
  expect(beside).toMatch(/ KQkq f6$/);
});

test.each([
  ['a move against the rules', "C20\tKing's Pawn Game\t1. e4 e5 2. e5", 'e5 in: C20'],
  ['a row that is cut off', "C20\tKing's Pawn Game", 'Not a row'],
  ['a second name for a position', 'C00\tAnother Name\t1. d4 e6 2. e4', 'Another Name'],
])('stops at %s and says where', (_, row, where) => {
  const french = 'C00\tFrench Defense: Normal Variation\t1. e4 e6 2. d4';
  expect(namedPositions([part(french)])).toHaveLength(1);
  expect(() => namedPositions([part(french, row)])).toThrow(where);
  expect(() => namedPositions([part(french), part(row)])).toThrow(where);
});

/** An opening as the other collection has it, with its name in another language. */
const opening = (english: string, name: string, more: Partial<Row> = {}): Row => ({
  item: 'Q1',
  lang: 'de',
  label_en: english,
  label: name,
  title_en: null,
  title: null,
  ...more,
});

const names = [
  'Grünfeld Defense: Exchange Variation',
  'Sicilian Defense: Najdorf Variation, English Attack',
  'Sicilian Defense: Scheveningen Variation, English Attack',
];

test('a German name belongs to the part of a name that is the same in English', () => {
  const rows = [
    opening('Grunfeld Defence', 'Grünfeld-Indische Verteidigung'),
    opening('Sicilian Defence, Najdorf Variation', 'Najdorf-Variante'),
    opening('Sicilian Defence, Najdorf Variation', 'Variante Najdorf', { lang: 'fr' }),
  ];
  expect(germanNames(rows, names)).toEqual({
    german: {
      'Grünfeld Defense': 'Grünfeld-Indische Verteidigung',
      'Sicilian Defense: Najdorf Variation': 'Najdorf-Variante',
    },
    unused: [],
  });
});

test('the title of the article goes before the label, and brackets are no part of a name', () => {
  // The first has an article only in German, the second one only in English.
  const rows = [
    opening('Grünfeld Defense', 'Grünfeld', { title: 'Grünfeld-Indisch (Schach)' }),
    opening('Najdorf', 'Najdorf-Variante', {
      title_en: 'Sicilian Defence, Najdorf Variation',
    }),
  ];
  expect(germanNames(rows, names).german).toEqual({
    'Grünfeld Defense': 'Grünfeld-Indisch',
    'Sicilian Defense: Najdorf Variation': 'Najdorf-Variante',
  });
});

test('where the names differ in English, a list says what belongs together', () => {
  const rows = [
    opening('English Attack', 'Englischer Angriff'),
    // The same in English, but this one is about something else.
    opening('Grünfeld Defense', 'Grünfeld und ähnliche'),
    opening('Open Game', 'Offene Spiele'),
  ];
  const [, najdorf, scheveningen] = names as [string, string, string];
  const list = { 'Englischer Angriff': [najdorf, scheveningen], 'Grünfeld und ähnliche': [] };
  expect(germanNames(rows, names, list)).toEqual({
    german: { [najdorf]: 'Englischer Angriff', [scheveningen]: 'Englischer Angriff' },
    unused: ['Grünfeld und ähnliche', 'Offene Spiele'],
  });
});

test.each([
  [
    'an opening that is not there',
    { 'Grünfeld-Indisch': ['Sicilian Defense: Dragon Variation'] },
    'Dragon',
  ],
  ['a name that is not there', { Drachenvariante: ['Sicilian Defense'] }, 'Drachenvariante'],
  ['two names for the same', { Abtauschvariante: ['Grünfeld Defense'] }, 'Grünfeld-Indisch'],
])('stops if the list names %s', (_, list, where) => {
  const rows = [
    opening('Grünfeld Defense', 'Grünfeld-Indisch'),
    opening('Exchange Variation', 'Abtauschvariante'),
  ];
  expect(germanNames(rows, names).unused).toEqual(['Abtauschvariante']);
  expect(() => germanNames(rows, names, list)).toThrow(where);
});
