import { Board } from 'chessops/board';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { emptySetup } from 'chessops/setup';
import { COLORS, ROLES } from 'chessops/types';
import { makeSquare } from 'chessops/util';
import { expect, test } from 'vitest';
import analysis from '../i18n/de/analysis';
import setup from '../i18n/de/setup';
import enAnalysis from '../i18n/en/analysis';
import enSetup from '../i18n/en/setup';
import { flawOf } from './flaw';
import { whatIsWrong } from './wording';

/** What the app says to a position, and which squares it marks. */
function judge(position: string): [sentence: string, squares: string] | undefined {
  const flaw = flawOf(parseFen(position).unwrap());
  return flaw && [whatIsWrong(flaw, setup, analysis), [...flaw.squares].map(makeSquare).join(' ')];
}

test.each([
  ['4k3/8/8/8/8/8/8/R7 w', 'Weiß hat keinen König', ''],
  ['r7/8/8/8/8/8/8/4K3 w', 'Schwarz hat keinen König', ''],
  ['4k3/8/8/8/8/8/8/K3K3 w', 'Weiß hat mehr als einen König', 'a1 e1'],
  ['k3k2k/8/8/8/8/8/8/3K4 b', 'Schwarz hat mehr als einen König', 'a8 e8 h8'],
  ['P3k3/8/8/8/8/8/8/4K3 w', 'Auf der ersten und letzten Reihe steht nie ein Bauer', 'a8'],
  ['4k3/8/8/8/8/8/8/p3K2P b', 'Auf der ersten und letzten Reihe steht nie ein Bauer', 'a1 h1'],
  ['4k3/8/8/8/8/8/4R3/4K3 w', 'Schwarz steht im Schach, ist aber nicht am Zug', 'e8'],
  ['4k3/3P4/8/8/8/8/8/4K3 w', 'Schwarz steht im Schach, ist aber nicht am Zug', 'e8'],
  ['4k3/8/8/8/8/3n4/8/4K3 b', 'Weiß steht im Schach, ist aber nicht am Zug', 'e1'],
  ['8/8/8/8/8/8/4k3/4K3 w', 'Zwei Könige stehen nie nebeneinander', 'e1 e2'],
  ['8/8/8/3k4/4K3/8/8/8 b', 'Zwei Könige stehen nie nebeneinander', 'e4 d5'],
  [
    '4k3/8/8/8/8/P7/PPPPPPPP/4K3 w',
    'Weiß hat mehr Figuren, als es geben kann',
    'a2 b2 c2 d2 e2 f2 g2 h2 a3',
  ],
  // Two of the knights were there from the start. The third was a pawn, and all of those are left.
  ['rnbqkbnr/pppppppp/n7/8/8/8/8/4K3 b', 'Schwarz hat mehr Figuren, als es geben kann', 'a6 b8 g8'],
  // One of ten queens was there from the start, and there were only eight pawns.
  [
    '4k3/pppp4/8/8/8/8/QQQQQ3/QQQQQK2 b',
    'Weiß hat mehr Figuren, als es geben kann',
    'a1 b1 c1 d1 e1 a2 b2 c2 d2 e2',
  ],
])('%s: %s', (position, sentence, squares) => {
  expect(judge(position)).toEqual([sentence, squares]);
});

test('in English as well', () => {
  const flaw = flawOf(parseFen('4k3/8/8/8/8/8/4R3/4K3 w').unwrap())!;
  expect(whatIsWrong(flaw, enSetup, enAnalysis)).toBe('Black is in check, but not to move');
});

test.each([
  ['nine queens', '4k3/8/8/8/8/8/QQQQQQQQ/Q3K3 b'],
  ['ten knights', '4k3/8/8/nnnnnnnn/nn6/8/8/K7 w'],
  ['three bishops on squares of one colour', '4k3/8/8/8/8/B7/1B6/K1B5 w'],
  ['five pawns on one file', '4k3/P7/P7/P7/P7/P7/8/4K3 w'],
  ['a king where the other one began', '4K3/8/8/8/8/8/8/4k3 b'],
  // The knight has made way for the rook.
  ['check by two pieces at once', '4k3/2N5/8/8/8/8/4R3/K7 b'],
  ['checkmate', 'R3k3/8/4K3/8/8/8/8/8 b'],
  ['stalemate', 'k7/8/1Q6/8/8/8/8/4K3 b'],
  ['nothing but the kings', '4k3/8/8/8/8/8/8/4K3 w'],
])('nothing is wrong with %s', (_, position) => {
  expect(flawOf(parseFen(position).unwrap())).toBeUndefined();
});

test('nobody has said yet who is to move', () => {
  const { board } = parseFen('4k3/8/8/8/8/8/8/4K3').unwrap();
  const flaw = flawOf({ board })!;
  expect(whatIsWrong(flaw, setup, analysis)).toBe('Wer ist am Zug?');
  expect(flaw.squares.isEmpty()).toBe(true);
});

test('while a king is still missing, one hears at once of a piece that is wrong', () => {
  expect(judge('8/8/8/8/8/8/8/P7 w')?.[1]).toBe('a1');
  expect(judge('4k3/8/8/8/8/8/8/4R3 w')?.[1]).toBe('e8');
});

test('chessops agrees, but does not count the pieces', () => {
  // Always the same boards, but as if somebody threw the pieces onto them. The numbers are those of
  // a simple generator (Park and Miller).
  let seed = 76;
  const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
  let possible = 0;
  for (let i = 0; i < 3000; i++) {
    const board = Board.empty();
    board.set(random(64), { color: 'white', role: 'king' });
    board.set(random(64), { color: 'black', role: 'king' });
    for (let more = random(8); more > 0; more--) {
      board.set(random(64), { color: COLORS[random(2)]!, role: ROLES[random(6)]! });
    }
    const turn = COLORS[random(2)]!;
    const flaw = flawOf({ board, turn });
    if (flaw?.kind === 'tooMany') continue;
    if (!flaw) possible++;
    const { isOk } = Chess.fromSetup({ ...emptySetup(), board, turn });
    expect(isOk, `${makeBoardFen(board)} ${turn}: ${flaw?.kind}`).toBe(!flaw);
  }
  // Neither all of them nor none
  expect(possible).toBeGreaterThan(300);
  expect(possible).toBeLessThan(2700);
});
