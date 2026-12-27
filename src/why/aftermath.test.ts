import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import { expect, test } from 'vitest';
import type { Finding, Score } from '../engine/engine';
import type { Line } from '../board/line';
import { aftermath } from './aftermath';
import cases from './cases.json';
import { gameUpTo, readFinding, type Case } from './cases.test-support';
import { play } from './play.test-support';

const found = (score: Score, moves = ''): Finding => ({
  score,
  moves: moves.split(' ').map((uci) => parseUci(uci) as NormalMove),
});

/** The moves that the board shows after the point where it is. */
function shown(line: Line): string {
  const next = line.forward();
  return next === line ? '' : `${makeUci(next.lastMove!)} ${shown(next)}`.trim();
}

test('a mate in at most five moves is shown to its end', () => {
  // A puzzle from Lichess, d7I3P
  const wrong = play('5r2/Q7/3kq2p/8/1P5P/6P1/P5PK/8 w - - 5 43', 'a7e3');
  const moves = 'e6e3 b4b5 f8g8 g3g4 g8g4 g2g3 e3g3 h2h1 g3h4';
  const { cost, line } = aftermath(wrong, found({ mate: 5 }, moves));
  expect(cost).toBe('mate');
  expect(shown(line)).toBe(moves);
  expect(line.position).toBe(wrong.position);
});

test('a mate that takes longer, or that the moves do not lead to, is not called one', () => {
  // Two puzzles from Lichess, hoHoA and 5607C
  const six = play('7r/1p2bk2/p1p1p3/2P3p1/1P1qB1Q1/P3RP2/5KP1/4r3 w - - 1 37', 'e4c6');
  const costly = 'd4e3 f2g3 e1e2 c6e8 f7e8 g4h5 h8h5 g3g4 h5h4 g4g3 e3f2';
  expect(aftermath(six, found({ mate: 6 }, costly)).cost).toBe('material');

  const long = play('r3BR2/ppp4p/5Qpk/6q1/3N4/2P1P2b/PP2P2K/R7 b - - 0 23', 'h3f5');
  const moves = 'd4f5 g5f5 f6f5 g6f5 a1g1 a8e8 f8e8 h6h5 e8g8 h5h6 g1h1 f5f4 h2g2';
  const reply = aftermath(long, found({ mate: 7 }, moves));
  expect(reply.cost).toBeUndefined();
  expect(shown(reply.line)).toBe('d4f5 g5f5 f6f5 g6f5 a1g1 a8e8 f8e8');

  const open = play('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4');
  expect(aftermath(open, found({ mate: 2 }, 'd8g5')).cost).toBeUndefined();
});

/** Black attacks the knight, and White moves the king instead of it. */
const hanging = () => play('1r5k/8/8/8/8/8/8/1N5K w - - 0 1', 'h1h2');

test('material is lost if two pawns or more are missing once nothing is taken for four half-moves', () => {
  const quiet = 'b8b1 h2g2 h8g8 g2f2 g8f8';
  const reply = aftermath(hanging(), found({ cp: 600 }, quiet));
  expect(reply.cost).toBe('material');
  // By then the board shows it.
  expect(shown(reply.line)).toBe('b8b1');
});

test('nothing is said about material if the moves end before that', () => {
  const reply = aftermath(hanging(), found({ cp: 600 }, 'b8b1 h2g2 h8g8 g2f2'));
  expect(reply.cost).toBeUndefined();
});

test('what is taken back counts, and so does a pawn that is promoted', () => {
  // The rook takes the knight, but is taken itself.
  const guarded = play('1r5k/8/8/8/8/8/8/1N1R3K w - - 0 1', 'h1h2');
  const traded = aftermath(guarded, found({ cp: -300 }, 'b8b1 d1b1 h8g8 b1b2 g8f8 b2b3'));
  expect(traded.cost).toBeUndefined();
  expect(shown(traded.line)).toBe('b8b1 d1b1');

  const racing = play('7k/8/8/8/8/8/1p6/6K1 w - - 0 1', 'g1g2');
  const queen = aftermath(racing, found({ cp: 900 }, 'b2b1q g2g3 h8g8 g3g4 g8f8'));
  expect(queen.cost).toBe('material');
});

test('a single pawn is not enough, and neither is what was missing before the move', () => {
  const pawn = play('1r5k/8/8/8/8/8/1P6/7K w - - 0 1', 'h1h2');
  expect(aftermath(pawn, found({ cp: 500 }, 'b8b2 h2g3 h8g8 g3f3 g8f8')).cost).toBeUndefined();

  // The queen has just taken the rook, and White does not take back.
  const rook = play('7k/8/8/8/3q4/2N5/8/3R3K b - - 0 1', 'd4d1 h1h2');
  expect(aftermath(rook, found({ cp: 900 }, 'd1d8 h2g2 h8g8 g2f2 g8f8')).cost).toBeUndefined();
});

test('a loss that is certain only from the seventh half-move on is not mentioned', () => {
  // Both rooks take a pawn each time, and at the end Black takes the knight.
  const five = play('2r4k/8/2P5/p7/2P5/p7/2N4K/R7 w - - 0 1', 'h2h1');
  const early = 'c8c6 a1a3 c6c4 a3a5 c4c2 h1g1 h8g8 g1f1 g8f8';
  expect(aftermath(five, found({ cp: 300 }, early)).cost).toBe('material');

  const seven = play('2r4k/p7/2P5/p7/2P5/p7/2P4K/R1N5 w - - 0 1', 'h2h1');
  const late = 'c8c6 a1a3 c6c4 a3a5 c4c2 a5a7 c2c1 h1h2 h8g8 h2g2 g8f8';
  const reply = aftermath(seven, found({ cp: 300 }, late));
  expect(reply.cost).toBeUndefined();
  expect(shown(reply.line)).toBe('c8c6 a1a3 c6c4 a3a5 c4c2 a5a7 c2c1');
});

test('the board shows six half-moves at most, but does not stop in the middle of an exchange', () => {
  const length = (id: string) => {
    const one = (cases as Case[]).find(({ puzzle }) => puzzle.id === id)!;
    const { line } = aftermath(gameUpTo(one), readFinding(one.after), readFinding(one.start));
    return shown(line).split(' ').length;
  };
  expect(length('Ps9GL')).toBe(6);
  expect(length('6NtaD')).toBe(7);
  expect(length('4o16w')).toBe(8);
  expect(length('7QC3z')).toBe(8);

  // Both rooks take one pawn after the other, twelve in all.
  const rooks = play('2r4k/p1P5/p1P5/p1P5/p1P5/p1P5/p1P4K/R7 w - - 0 1', 'h2h1');
  const ten = 'c8c7 a1a2 c7c6 a2a3 c6c5 a3a4 c5c4 a4a5 c4c3 a5a6';
  expect(shown(aftermath(rooks, found({ cp: 0 }, `${ten} c3c2 a6a7 h8g8`)).line)).toBe(ten);
});

test('whoever has only missed a chance sees how lost material comes back', () => {
  // The queen is lost after six half-moves, and most of it is back after eight.
  const one = (cases as Case[]).find(({ puzzle }) => puzzle.id === 'jATUl')!;
  const after = (start?: Finding) => aftermath(gameUpTo(one), readFinding(one.after), start);
  const moves = one.after.moves.split(' ');
  expect(shown(after(readFinding(one.start)).line)).toBe(moves.slice(0, 8).join(' '));
  // Nothing of that is said before the start of the puzzle is known, or if the position gets worse.
  expect(shown(after().line)).toBe(moves.slice(0, 6).join(' '));
  // At the start it is the opponent's turn, so this is good for the player.
  const winning = found({ cp: -2000 }, 'f1e1');
  expect(after(winning).cost).toBe('worse');
  expect(shown(after(winning).line)).toBe(moves.slice(0, 6).join(' '));
});

test('it has to be back for good, and after ten half-moves at the latest', () => {
  const even = found({ cp: 0 }, 'h2h3');
  // The bishop takes a rook, but is taken itself. Only then the king takes the other rook.
  const back = play('1rr3k1/8/8/8/8/PN6/1B5P/4K3 w - - 0 1', 'e1e2');
  const ten = 'b8b3 e2d2 g8f8 h2h3 b3a3 h3h4 a3c3 b2c3 c8c3 d2c3';
  const reply = aftermath(back, found({ cp: 0 }, `${ten} f8e8 c3d3 e8d7 h4h5`), even);
  expect(reply.cost).toBe('missed');
  expect(shown(reply.line)).toBe(ten);

  // The rook takes the knight and two pawns, and is taken after twelve half-moves.
  const late = play('1r5k/8/8/8/2P5/4B3/P7/1N5K w - - 0 1', 'h1h2');
  const six = 'b8b1 h2g2 b1b2 g2g3 b2a2 g3f3';
  const rest = 'a2c2 f3g3 c2c4 g3f3 c4c1 e3c1 h8g8 f3e3 g8f8 e3e4';
  const tooLate = aftermath(late, found({ cp: 0 }, `${six} ${rest}`), even);
  expect(tooLate.cost).toBe('missed');
  expect(shown(tooLate.line)).toBe(six);
});

test('once the game is over, nothing more can be taken', () => {
  // The king takes the queen, and nobody can win any more.
  const queen = play('7k/8/8/8/8/3Q4/8/1K6 w - - 0 1', 'd3h7');
  expect(aftermath(queen, found({ cp: 0 }, 'h8h7')).cost).toBe('material');
});

test('material does not matter to a player who still gives mate', () => {
  // The rook has to take the queen, and then the knight gives mate.
  const wrong = play('5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1', 'c4g8');
  const reply = aftermath(wrong, found({ mate: -1 }, 'f8g8 h6f7'));
  expect(reply.cost).toBeUndefined();
  expect(shown(reply.line)).toBe('f8g8 h6f7');
});

test('a position is worse if it costs five points of a hundred, or else only a chance was missed', () => {
  // In this line nothing is taken, and White is to move at its start and Black after the move.
  const wrong = play('7k/8/8/8/8/8/P7/7K w - - 0 1', 'h1h2');
  const after = (cp: number) => found({ cp }, 'h8g8');
  const start = (score: Score) => found(score, 'a2a4');
  // By the formula of Lichess, 54 hundredths of a pawn are 4.95 points, and 55 are 5.05.
  expect(aftermath(wrong, after(54), start({ cp: 0 })).cost).toBe('missed');
  expect(aftermath(wrong, after(55), start({ cp: 0 })).cost).toBe('worse');
  expect(aftermath(wrong, after(-300), start({ cp: 300 })).cost).toBe('missed');
  expect(aftermath(wrong, after(-300), start({ mate: 3 })).cost).toBe('worse');
  expect(aftermath(wrong, found({ mate: 7 }, 'h8g8'), start({ cp: -2000 })).cost).toBe('missed');
  expect(aftermath(wrong, found({ mate: -7 }, 'h8g8'), start({ mate: 3 })).cost).toBe('missed');
});

test('the start of the puzzle counts, even if the opponent moves first there', () => {
  // Black is worse by three pawns and has the first move.
  const wrong = play('7k/8/8/8/8/8/P7/7K b - - 0 1', 'h8g8 h1h2');
  const after = found({ cp: -300 }, 'g8f8');
  expect(aftermath(wrong, after, found({ cp: -300 }, 'h8g8')).cost).toBe('missed');
  expect(aftermath(wrong, after, found({ cp: -900 }, 'h8g8')).cost).toBe('worse');
});

const checked = (cases as Case[]).filter(({ cost }) => cost);

test.each(checked)('$puzzle.id, $wrong: $cost', (one) => {
  const { cost } = aftermath(gameUpTo(one), readFinding(one.after), readFinding(one.start));
  expect(cost).toBe(one.cost);
});
