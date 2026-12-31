import { afterEach, expect, test, vi } from 'vitest';
import { dateWriter } from '../i18n/date';
import deGame from '../i18n/de/game';
import de from '../i18n/de/read-in';
import enGame from '../i18n/en/game';
import en from '../i18n/en/read-in';
import { describeFlaw, rowFor } from './file-wording';
import { takeApart } from './pgn';
import { fromChessCom, inFile } from './pgn.test-support';

afterEach(() => vi.unstubAllEnvs());

const inGerman = (text: string) =>
  rowFor(takeApart(text), { file: de, game: deGame }, dateWriter('de'));
const inEnglish = (text: string) =>
  rowFor(takeApart(text), { file: en, game: enGame }, dateWriter('en'));

test('a game in a file says who has played it, how it has ended, and when it was', () => {
  const file = inFile(
    { White: 'InventedRook', Black: 'MadeUpPawn', Date: '2026.11.12' },
    '1. e4 e5 1-0',
  );
  const row = { name: 'InventedRook – MadeUpPawn', aside: '1–0' };
  expect(inGerman(file)).toEqual({ ...row, small: '12.11.2026' });
  expect(inEnglish(file)).toEqual({ ...row, small: 'Nov 12, 2026' });
  vi.stubEnv('TZ', 'Europe/Berlin');
  expect(inGerman(fromChessCom)).toEqual({
    name: 'MadeUpPawn – NobodysBishop',
    small: '13.11.2026, 08:15',
    aside: '1–0',
  });
});

test.each([
  ['1. e4 e5 0-1', '0–1'],
  ['1. e4 e5 1/2-1/2', '½–½'],
  ['1. e4 e5 *', 'Abgebrochen'],
])('%s ends with %s', (moves, result) => {
  expect(inGerman(inFile({}, moves))).toEqual({
    name: 'Weiß – Schwarz',
    small: '',
    aside: result,
  });
});

test.each([
  [{ Variant: 'Atomic' }, '1. e4 1-0', '1–0', 'Schachvarianten gehen hier nicht'],
  [{ FEN: '8/8/8/8/8/8/8/K7 w - - 0 1' }, '1. Kb1 1-0', '1–0', 'So kann keine Partie beginnen'],
  [{ Result: '0-1' }, '1. e4 e5', '0–1', 'Das Ende dieser Partie fehlt'],
])('it says as well why nobody can look at it: %s, %s', (tags, moves, result, why) => {
  const players = { White: 'InventedRook', Date: '2026.11.12' };
  expect(inGerman(inFile({ ...players, ...tags }, moves))).toEqual({
    name: 'InventedRook – Schwarz',
    small: `12.11.2026 · ${why}`,
    aside: result,
  });
});

test('if a move is against the rules, it says which one', () => {
  expect(describeFlaw({ kind: 'move', number: 12 }, de)).toBe('Zug 12 ist gegen die Regeln');
});
