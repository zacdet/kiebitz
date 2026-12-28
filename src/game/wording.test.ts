import { expect, test } from 'vitest';
import de from '../i18n/de/game';
import { begin, play } from './game.test-support';
import { describeGame } from './wording';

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
