import type { Color } from 'chessops/types';
import { describe, expect, test } from 'vitest';
import type { Score } from '../engine/engine';
import de from '../i18n/de/analysis';
import dePicture from '../i18n/de/picture';
import deSetUp from '../i18n/de/setup';
import deNames from '../i18n/de/why';
import en from '../i18n/en/analysis';
import enPicture from '../i18n/en/picture';
import enSetUp from '../i18n/en/setup';
import enNames from '../i18n/en/why';
import { Chess } from 'chessops/chess';
import { position } from '../why/play.test-support';
import {
  asNumber,
  canStillCastle,
  ending,
  whatStandsThere,
  whiteChances,
  whoIsBetter,
} from './wording';

/** A score, for which side to move it is, and what the app says to that. */
type Example = [Score, Color, string];

test.each<Example>([
  [{ cp: 80 }, 'white', 'Weiß steht etwas besser (+0,8)'],
  [{ mate: -3 }, 'white', 'Schwarz setzt in 3 Zügen matt'],
  [{ mate: 3 }, 'black', 'Schwarz setzt in 3 Zügen matt'],
  [{ mate: -12 }, 'black', 'Weiß setzt in 12 Zügen matt'],
  [{ mate: 1 }, 'white', 'Weiß setzt in einem Zug matt'],
  // The number counts from White's side, whoever has to move.
  [{ cp: 80 }, 'black', 'Schwarz steht etwas besser (−0,8)'],
  [{ cp: -250 }, 'black', 'Weiß steht besser (+2,5)'],
  [{ cp: 1234 }, 'white', 'Weiß steht auf Gewinn (+12,3)'],
])('%o with %s to move: %s', (score, turn, words) => {
  expect(whoIsBetter(score, turn, de)).toBe(words);
});

test('in English as well', () => {
  expect(whoIsBetter({ cp: 80 }, 'white', en)).toBe('White is slightly better (+0.8)');
  expect(whoIsBetter({ mate: 3 }, 'black', en)).toBe('Black mates in 3 moves');
});

describe('the words follow the winning chances', () => {
  // By the formula of Lichess, 55, 65 and 75 of 100 are 0.545, 1.681 and 2.984 pawns.
  test.each<Example>([
    [{ cp: 0 }, 'white', 'Equal (0.0)'],
    [{ cp: 4 }, 'white', 'Equal (0.0)'],
    [{ cp: -4 }, 'white', 'Equal (0.0)'],
    [{ cp: 5 }, 'black', 'Equal (−0.1)'],
    [{ cp: 54 }, 'white', 'Equal (+0.5)'],
    [{ cp: 55 }, 'white', 'White is slightly better (+0.6)'],
    [{ cp: -55 }, 'white', 'Black is slightly better (−0.6)'],
    [{ cp: 168 }, 'white', 'White is slightly better (+1.7)'],
    [{ cp: 169 }, 'white', 'White is better (+1.7)'],
    [{ cp: 298 }, 'white', 'White is better (+3.0)'],
    [{ cp: 299 }, 'white', 'White is winning (+3.0)'],
  ])('%o with %s to move: %s', (score, turn, words) => {
    expect(whoIsBetter(score, turn, en)).toBe(words);
  });
});

test.each<Example>([
  [{ cp: 123 }, 'white', '+1,2'],
  [{ cp: 123 }, 'black', '−1,2'],
  [{ cp: 0 }, 'black', '0,0'],
  // Next to moves that lead to nothing special, a mate must say whose it is.
  [{ mate: 3 }, 'white', '+M3'],
  [{ mate: 3 }, 'black', '−M3'],
  [{ mate: -2 }, 'white', '−M2'],
])('as a number, %o with %s to move is %s', (score, turn, number) => {
  expect(asNumber(score, turn, de)).toBe(number);
});

test.each([
  ['checkmate', 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'],
  ['stalemate', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'],
  ['tooFewPieces', '8/8/4k3/8/8/3NK3/8/8 w - - 0 1'],
  // Nobody can force mate here, but it is possible.
  [undefined, '8/8/4k3/8/8/2NNK3/8/8 w - - 0 1'],
  [undefined, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
])('%s: %s', (how, fen) => {
  expect(ending(position(fen))).toBe(how);
});

describe('the bar shows the winning chances of White', () => {
  const start = Chess.default();
  const blackToMove = position('4k3/8/8/8/8/8/4P3/4K3 b - - 0 1');

  // By the formula of Lichess, one pawn makes 59.1 of 100.
  test.each<[Chess, Score | undefined, number]>([
    [start, { cp: 100 }, 59.1],
    [blackToMove, { cp: 100 }, 40.9],
    [start, { mate: 2 }, 100],
    [blackToMove, { mate: 2 }, 0],
    [start, undefined, 50],
  ])('while the game goes on', (position, score, chances) => {
    expect(whiteChances(position, score)).toBeCloseTo(chances, 1);
  });

  test.each([
    ['White has won', '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', 100],
    ['Black has won', 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', 0],
    ['nobody has won', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 50],
  ])('at its end: %s', (_, fen, chances) => {
    expect(whiteChances(position(fen))).toBe(chances);
  });
});

test('who can still castle, and to which side', () => {
  const [a1, h1, a8, h8] = [0, 7, 56, 63];
  expect(canStillCastle(a1, deSetUp, de)).toBe('Weiß kann noch lang rochieren');
  expect(canStillCastle(h1, deSetUp, de)).toBe('Weiß kann noch kurz rochieren');
  expect(canStillCastle(a8, enSetUp, en)).toBe('Black can still castle long');
  expect(canStillCastle(h8, enSetUp, en)).toBe('Black can still castle short');
});

test('what the app asks about a square of which a picture does not say enough', () => {
  expect(whatStandsThere({ color: 'white', role: 'queen' }, dePicture, deNames)).toBe(
    'Steht im Kreis eine weiße Dame? Sonst ändere es.',
  );
  expect(whatStandsThere({ color: 'black', role: 'queen' }, dePicture, deNames)).toBe(
    'Steht im Kreis eine schwarze Dame? Sonst ändere es.',
  );
  expect(whatStandsThere({ color: 'white', role: 'rook' }, dePicture, deNames)).toBe(
    'Steht im Kreis ein weißer Turm? Sonst ändere es.',
  );
  expect(whatStandsThere({ color: 'black', role: 'knight' }, enPicture, enNames)).toBe(
    'Is there a black knight in the circle? If not, change it.',
  );
  expect(whatStandsThere(undefined, dePicture, deNames)).toBe(
    'Ist das Feld im Kreis leer? Sonst ändere es.',
  );
});
