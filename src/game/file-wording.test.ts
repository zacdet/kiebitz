import { afterEach, expect, test, vi } from 'vitest';
import deGame from '../i18n/de/game';
import de from '../i18n/de/read-in';
import enGame from '../i18n/en/game';
import en from '../i18n/en/read-in';
import { linesFor } from './file-wording';
import { readGame } from './pgn';
import { fromChessCom, inFile } from './pgn.test-support';

afterEach(() => vi.unstubAllEnvs());

const inGerman = (text: string) => linesFor(readGame(text), { file: de, game: deGame }, 'de');
const inEnglish = (text: string) => linesFor(readGame(text), { file: en, game: enGame }, 'en');

test('a game in a file says who has played it, how it has ended, and when it was', () => {
  const file = inFile(
    { White: 'InventedRook', Black: 'MadeUpPawn', Date: '2026.11.12' },
    '1. e4 e5 1-0',
  );
  expect(inGerman(file)).toEqual([['InventedRook – MadeUpPawn', '1–0'], ['12.11.2026']]);
  expect(inEnglish(file)).toEqual([['InventedRook – MadeUpPawn', '1–0'], ['Nov 12, 2026']]);
  vi.stubEnv('TZ', 'Europe/Berlin');
  expect(inGerman(fromChessCom)).toEqual([
    ['MadeUpPawn – NobodysBishop', '1–0'],
    ['13.11.2026, 08:15'],
  ]);
});

test.each([
  ['1. e4 e5 0-1', '0–1'],
  ['1. e4 e5 1/2-1/2', '½–½'],
  ['1. e4 e5 *', 'Abgebrochen'],
])('%s ends with %s', (moves, result) => {
  expect(inGerman(inFile({}, moves))).toEqual([['Weiß – Schwarz', result]]);
});

test.each([
  [{ Variant: 'Atomic' }, '1. e4 1-0', '1–0', 'Schachvarianten gehen hier nicht'],
  [{ FEN: '8/8/8/8/8/8/8/K7 w - - 0 1' }, '1. Kb1 1-0', '1–0', 'So kann keine Partie beginnen'],
  [{ Result: '0-1' }, '1. e4 e5', '0–1', 'Das Ende dieser Partie fehlt'],
  [{}, '1. e4 e5 2. Ke3 1-0', '1–0', 'Zug 2 ist gegen die Regeln'],
])('it says as well why nobody can look at it: %s, %s', (headers, moves, result, why) => {
  const players = { White: 'InventedRook', Date: '2026.11.12' };
  expect(inGerman(inFile({ ...players, ...headers }, moves))).toEqual([
    ['InventedRook – Schwarz', result],
    ['12.11.2026'],
    [why],
  ]);
});
