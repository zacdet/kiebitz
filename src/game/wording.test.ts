import { expect, test } from 'vitest';
import deElo from '../i18n/de/elo';
import de from '../i18n/de/game';
import enElo from '../i18n/en/elo';
import en from '../i18n/en/game';
import { begin, kept, play } from './game.test-support';
import { Game } from './game';
import type { End } from './entry';
import { summarize } from './summary';
import { describeEnd, describeGame, describeOpponents } from './wording';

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
});

test('above the opponents, it says which one is easy and who suits the player', () => {
  expect(describeOpponents(1, de, deElo)).toBe('Gegner: 1 ist ganz leicht, 8 sehr stark');
  expect(describeOpponents(2, de, deElo)).toBe('Gegner: 1 ist ganz leicht, 2 passt zu dir');
  expect(describeOpponents(8, en, enElo)).toBe('Opponent: 1 is very easy, 8 suits you');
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
