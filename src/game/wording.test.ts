import { afterEach, describe, expect, test, vi } from 'vitest';
import { dateWriter } from '../i18n/date';
import deElo from '../i18n/de/elo';
import de from '../i18n/de/game';
import enElo from '../i18n/en/elo';
import en from '../i18n/en/game';
import { begin, kept, play, readIn } from './game.test-support';
import { Game } from './game';
import type { End, Entry } from './entry';
import { inFile } from './pgn.test-support';
import { summarize } from './summary';
import {
  describeEnd,
  describeGame,
  describeOpponent,
  describeOpponents,
  describeTime,
  nameGame,
  rowOf,
} from './wording';

afterEach(() => vi.unstubAllEnvs());

const opponent = { number: 3, version: 0 };
const mateByBlack = 'f2f3 e7e5 g2g4 d8h4';
const thirdTime = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8';

test.each([
  [begin('white', { opponent }), 'Du bist am Zug'],
  [begin('black', { opponent }), 'Gegner 3 überlegt'],
  [play(begin('black', { opponent }), mateByBlack), 'Schachmatt, du hast gewonnen'],
  [play(begin('white', { opponent }), mateByBlack), 'Schachmatt, Gegner 3 hat gewonnen'],
  [begin('white').resign(), 'Du hast aufgegeben'],
  [begin('black').resign(), 'Du hast aufgegeben'],
  [Game.of([...begin('white').entries, { kind: 'end', by: 'abandoned' }]), 'Partie abgebrochen'],
  [play(begin('white', { start: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1' }), 'g6f7'), 'Remis: Patt'],
  [
    play(begin('white', { start: '8/8/4k3/8/8/4Kp2/8/8 w - - 0 1' }), 'e3f3'),
    'Remis: zu wenig Figuren',
  ],
  [play(begin('white'), thirdTime), 'Remis: dreimal dieselbe Stellung'],
  [
    play(begin('white', { start: '8/8/4k3/8/8/4K3/4R3/8 w - - 99 80' }), 'e2d2'),
    'Remis: 50 Züge ohne Schlagen und Bauernzug',
  ],
])('it says whose turn it is, or how the game has ended: %#', (game, words) => {
  expect(describeGame(game, de)).toBe(words);
});

test('as long as a draw may still lead to a halt, it does not say how the game has ended', () => {
  const start = '7k/8/5KQ1/8/8/8/8/8 w - - 0 1';
  const game = play(begin('white', { opponent, start, halts: true }), 'g6f7');
  expect(describeGame(game, de)).toBe('Gegner 3 überlegt');
  expect(describeGame(game.finish(), de)).toBe('Remis: Patt');
});

test('if only another version of the app knows how a game has ended, it says no more than that', () => {
  const end = { kind: 'end', by: 'time', winner: 'black' } as unknown as End;
  expect(describeGame(Game.of([...begin('white').entries, end]), de)).toBe('Partie zu Ende');
  const inFileOnly = readIn(inFile({}, '1. e4 *'), 'white').filter(({ kind }) => kind !== 'end');
  const drawn = { kind: 'end', by: 'agreement' } as unknown as End;
  expect(describeGame(Game.of([...inFileOnly, drawn]), de)).toBe('Partie zu Ende');
});

test('the page of a game is called after the opponent', () => {
  expect(nameGame(begin('white', { opponent }), de)).toBe('Partie gegen Gegner 3');
  expect(nameGame(begin('black', { opponent }), en)).toBe('Game against opponent 3');
});

test('above the opponents, it says which one is easy and who suits the player', () => {
  expect(describeOpponents(1, de, deElo)).toBe('1 ist ganz leicht, 8 sehr stark');
  expect(describeOpponents(2, de, deElo)).toBe('1 ist ganz leicht, 2 passt zu dir');
  expect(describeOpponents(8, en, enElo)).toBe('1 is very easy, 8 suits you');
});

test.each([
  [begin('white'), 'Noch nicht zu Ende'],
  [play(begin('black'), mateByBlack), 'Gewonnen'],
  [play(begin('white'), mateByBlack), 'Verloren'],
  [begin('white').resign(), 'Verloren'],
  [play(begin('white'), thirdTime), 'Remis'],
  [Game.of([...begin('white').entries, { kind: 'end', by: 'abandoned' }]), 'Abgebrochen'],
])('in a list, it says what has come of the game for the player: %#', (game, words) => {
  const [summary] = summarize(kept('any', game.entries));
  expect(describeEnd(summary!, de)).toBe(words);
});

test('in a list, it says when a game was played, which is not when it came out of a file', () => {
  vi.stubEnv('TZ', 'Europe/Berlin');
  const inList = (entries: readonly Entry[]) => {
    const [summary] = summarize(kept('any', entries, Date.UTC(2026, 11, 29, 18, 3)));
    return describeTime(summary!, dateWriter('de'));
  };
  expect(inList(begin('white').entries)).toBe('29.12.2026, 19:03');
  const from = (tags: Record<string, string>) => inList(readIn(inFile(tags, '1. e4 1-0'), 'white'));
  expect(from({ Date: '2026.11.12' })).toBe('12.11.2026');
  expect(from({ Date: '????.??.??' })).toBe('');
});

test('a row says whom a game was against, when it was and with what, and how it has ended', () => {
  const entries = kept('any', begin('white', { opponent }).resign().entries);
  const [summary] = summarize(entries);
  const row = rowOf(summary!, de, () => '4. Mai', 'Zählt nicht');
  expect(row).toEqual({
    name: 'Gegner 3',
    small: '4. Mai · Weiß · Zählt nicht',
    aside: 'Verloren',
  });
  expect(rowOf(summary!, de, () => '4. Mai').small).toBe('4. Mai · Weiß');
});

describe('a game from a file', () => {
  const players = { White: 'MadeUpPawn', Black: 'NobodysBishop' };
  const mate = '1. f3 e5 2. g4 Qh4# 0-1';

  // Next to the board, there is no room for a name of which nobody knows how long it is.
  test.each([
    [mate, 'white', 'Schachmatt, du hast verloren', 'Verloren'],
    [mate, 'black', 'Schachmatt, du hast gewonnen', 'Gewonnen'],
    // The file does not say why: they may have resigned, or run out of time.
    ['1. e4 e5 0-1', 'white', 'Du hast verloren', 'Verloren'],
    ['1. e4 e5 0-1', 'black', 'Du hast gewonnen', 'Gewonnen'],
    ['1. e4 e5 1-0', 'black', 'Du hast verloren', 'Verloren'],
    ['1. e4 e5 1/2-1/2', 'white', 'Remis', 'Remis'],
    ['1. e4 e5 *', 'white', 'Partie abgebrochen', 'Abgebrochen'],
  ] as const)('%s for %s: %s', (moves, player, words, inList) => {
    const entries = readIn(inFile(players, moves), player);
    expect(describeGame(Game.of(entries), de)).toBe(words);
    expect(describeEnd(summarize(kept('any', entries))[0]!, de)).toBe(inList);
  });

  test('that lacks its end is not over', () => {
    const entries = readIn(inFile(players, mate), 'white');
    const game = Game.of(entries.filter(({ kind }) => kind !== 'end'));
    expect(describeGame(game, de)).toBe('Noch nicht zu Ende');
  });
});

test('whoever plays against the player has a number, a name or at least a colour', () => {
  expect(describeOpponent(begin('white', { opponent }).beginning, de)).toBe('Gegner 3');
  const against = (tags: Record<string, string>) =>
    describeOpponent(Game.of(readIn(inFile(tags, '1. e4 1-0'), 'black')).beginning, de);
  expect(against({ White: 'MadeUpPawn', Black: 'NobodysBishop' })).toBe('MadeUpPawn');
  expect(against({ Black: 'NobodysBishop' })).toBe('Weiß');
});
