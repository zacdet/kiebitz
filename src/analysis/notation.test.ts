import { makeFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import de from '../i18n/de/analysis';
import deNames from '../i18n/de/why';
import en from '../i18n/en/analysis';
import enNames from '../i18n/en/why';
import { play } from '../why/play.test-support';
import { oneByOne, spoken, writeDown } from './notation';

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('a line is written down in full moves, wherever in it the board is', () => {
  const line = play(start, 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 e1h1');
  const written = [
    {
      number: '1.',
      moves: [
        { ply: 1, san: 'e4' },
        { ply: 2, san: 'e5' },
      ],
    },
    {
      number: '2.',
      moves: [
        { ply: 3, san: 'Nf3' },
        { ply: 4, san: 'Nc6' },
      ],
    },
    {
      number: '3.',
      moves: [
        { ply: 5, san: 'Bb5' },
        { ply: 6, san: 'a6' },
      ],
    },
    { number: '4.', moves: [{ ply: 7, san: 'O-O' }] },
  ];
  expect(writeDown(line)).toEqual(written);
  expect(writeDown(line.at(2))).toEqual(written);
  expect(writeDown(line.first())).toEqual(written);
});

test('if Black begins, dots stand for the move of White', () => {
  const afterThree = makeFen(play(start, 'f2f3 e7e5 g2g4').position.toSetup());
  expect(writeDown(play(afterThree, 'd8h4'))).toEqual([
    { number: '2…', moves: [{ ply: 1, san: 'Qh4#' }] },
  ]);
});

test('what somebody has played instead of the game never shares an entry with it', () => {
  const line = play(start, 'e2e4 e7e5 g1f3 b8c6 f1b5');
  const entries = (parting: number) =>
    writeDown(line, parting).map(({ number, moves }) =>
      [number, ...moves.map(({ san }) => san)].join(' '),
    );
  expect(entries(3)).toEqual(['1. e4 e5', '2. Nf3', '2… Nc6', '3. Bb5']);
  expect(entries(2)).toEqual(['1. e4 e5', '2. Nf3 Nc6', '3. Bb5']);
});

test('on its own, every move has a number', () => {
  const after = (fen: string, moves: string) => oneByOne(writeDown(play(fen, moves)));
  expect(after(start, 'e2e4 e7e5 g1f3')).toEqual([
    { ply: 1, number: '1.', san: 'e4' },
    { ply: 2, number: '1…', san: 'e5' },
    { ply: 3, number: '2.', san: 'Nf3' },
  ]);
  const afterThree = makeFen(play(start, 'f2f3 e7e5 g2g4').position.toSetup());
  expect(after(afterThree, 'a7a6 a2a3 d8h4')).toEqual([
    { ply: 1, number: '2…', san: 'a6' },
    { ply: 2, number: '3.', san: 'a3' },
    { ply: 3, number: '3…', san: 'Qh4#' },
  ]);
});

test.each([
  ['e4', 'e4', 'e4'],
  ['Nf3', 'Springer f3', 'knight f3'],
  ['Qxf7#', 'Dame schlägt f7 matt', 'queen takes f7 mate'],
  ['exd6+', 'e schlägt d6 Schach', 'e takes d6 check'],
  ['Nbd2', 'Springer b d2', 'knight b d2'],
  ['R1xa3', 'Turm 1 schlägt a3', 'rook 1 takes a3'],
  ['b8=Q', 'b8 Dame', 'b8 queen'],
  ['O-O', 'Kurze Rochade', 'Castles short'],
  ['O-O-O+', 'Lange Rochade Schach', 'Castles long check'],
])('%s is read out as “%s”', (san, german, english) => {
  expect(spoken(san, de, deNames)).toBe(german);
  expect(spoken(san, en, enNames)).toBe(english);
});
