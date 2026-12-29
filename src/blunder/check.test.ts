import { INITIAL_FEN } from 'chessops/fen';
import { describe, expect, test } from 'vitest';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { play } from '../why/play.test-support';
import { check, isGood } from './check';

type Asked = Parameters<typeof check>;

/** The last of these moves, if the engine finds this before and after it. */
const asked = (
  moves: string,
  before: WrittenFinding,
  after: WrittenFinding | undefined,
  { strength = 1500, fen = INITIAL_FEN } = {},
): Asked => [
  play(fen, moves),
  { before: readFinding(before), after: after && readFinding(after) },
  strength,
];

/** What the check says about it. */
const checked = (...about: Parameters<typeof asked>) => check(...asked(...about));

describe('a move that gives away winning chances', () => {
  // White does not see that the queen hangs.
  const missed = 'e2e4 e7e5 g1f3 d8h4 b1c3';

  test('is a blunder from 15 of a hundred on', () => {
    const before = { cp: 800, moves: 'f3h4 g8f6 h4f3' };
    const { isBlunder, points } = checked(missed, before, { cp: -40, moves: 'h4d8 d2d4 e5d4' });
    expect(isBlunder).toBe(true);
    // 89.7 before it, 52.7 after it
    expect(points).toBeCloseTo(37, 0);
  });

  test('is none below that, and the weaker the player, the more it takes', () => {
    const before = { cp: 0, moves: 'f1c4 g8f6' };
    const after = { cp: 240, moves: 'h4d8 d2d4 e5d4' };
    expect(checked(missed, before, after, { strength: 1300 }).isBlunder).toBe(false);
    expect(checked(missed, before, after, { strength: 1600 }).isBlunder).toBe(true);
  });
});

describe('a move that ends the game', () => {
  test('is a blunder if it turns a win into a stalemate', () => {
    // The king in the corner has no square left, and nothing attacks it.
    const fen = '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1';
    const { isBlunder, points } = checked('g1g6', { mate: 1, moves: 'g1g7' }, undefined, { fen });
    expect(isBlunder).toBe(true);
    expect(points).toBe(50);
  });

  // White is a queen up, and the knights only go back and forth.
  const upAQueen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  test('is a blunder if it repeats a winning position for the third time', () => {
    const before = { cp: 900, moves: 'e2e4 d7d5' };
    // The engine does not know what was on the board before, and still sees a win.
    const after = { cp: -900, moves: 'g8f6 e2e4' };
    const twice = 'h2h3 g8f6 g1f3 f6g8 f3g1';
    expect(checked(twice, before, after, { fen: upAQueen }).isBlunder).toBe(false);
    const thrice = `${twice} g8f6 g1f3 f6g8 f3g1`;
    expect(checked(thrice, before, after, { fen: upAQueen }).isBlunder).toBe(true);
  });

  test('is a blunder if it throws away a win, even if a weak player has little to lose', () => {
    const thrice = 'h2h3 g8f6 g1f3 f6g8 f3g1 g8f6 g1f3 f6g8 f3g1';
    const from = (cp: number) =>
      checked(thrice, { cp, moves: 'e2e4 d7d5' }, undefined, { fen: upAQueen, strength: 1100 });
    expect(from(320).points).toBeCloseTo(14, 1);
    expect(from(320).isBlunder).toBe(true);
    // From there on, the analysis board says that White is winning.
    expect(from(299).isBlunder).toBe(true);
    expect(from(298).isBlunder).toBe(false);
  });

  test('is none if whoever is about to lose repeats the position', () => {
    const thrice = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8';
    const before = { cp: -900, moves: 'f6e4 d2d3' };
    // Without the repetition, the engine even sees a mate.
    const after = { mate: 9, moves: 'e2e4 d7d5' };
    const { isBlunder, points } = checked(thrice, before, after, { fen: upAQueen });
    expect(isBlunder).toBe(false);
    expect(points).toBeLessThan(0);
  });

  test('is none if it gives mate, even if the engine has not seen that', () => {
    const before = { cp: 150, moves: 'g1f3 g8f6' };
    const { isBlunder, points } = checked('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7', before, undefined);
    expect(isBlunder).toBe(false);
    expect(points).toBeLessThan(0);
  });
});

test('how the game really went on says nothing about a move', () => {
  const fen = '4k3/8/8/3p4/8/8/3P4/3RK3 w - - 0 1';
  const game = play(fen, 'd1c1 e8e7 c1c4 d5c4 e1e2 e7d6 e2e3 d6e5 e3e2').at(3);
  const look = {
    before: readFinding({ cp: 450, moves: 'c1c5 e7d6' }),
    // The engine begins with the same moves. What comes after them, it has not said.
    after: readFinding({ cp: -150, moves: 'd5c4 e1e2' }),
  };
  expect(check(game, look, 1100)).toEqual(check(game.withoutRest(), look, 1100));
});

describe('the first choice of the engine', () => {
  test('is never a blunder, not even if the engine changes its mind after it', () => {
    const before = { cp: 100, moves: 'b1c3 h4d8' };
    const after = { cp: 300, moves: 'h4d8 d2d4' };
    const { isBlunder, points } = checked('e2e4 e7e5 g1f3 d8h4 b1c3', before, after);
    expect(points).toBeGreaterThan(15);
    expect(isBlunder).toBe(false);
  });

  test('may also be castling, which the engine writes in another way', () => {
    const moves = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1';
    const after = { cp: 300, moves: 'g8f6 d2d3' };
    expect(checked(moves, { cp: 100, moves: 'e1g1 g8f6' }, after).isBlunder).toBe(false);
    expect(checked(moves, { cp: 100, moves: 'c2c3 g8f6' }, after).isBlunder).toBe(true);
  });
});

describe('a move that lets the opponent give mate', () => {
  const moves = 'f2f3 e7e5 g2g4';
  const after = { mate: 1, moves: 'd8h4' };

  test('is a blunder, however bad the position was before', () => {
    // Only 12 points are left to lose.
    const { isBlunder, points } = checked(moves, { cp: -550, moves: 'e2e4 d7d5' }, after, {
      strength: 2200,
    });
    expect(points).toBeCloseTo(12.1, 1);
    expect(isBlunder).toBe(true);
  });

  test('is none if they could do so before', () => {
    expect(checked(moves, { mate: -9, moves: 'e2e4 d7d5' }, after).isBlunder).toBe(false);
  });

  test('is none if it is the player who can give mate then', () => {
    const fen = '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1';
    // The engine has not seen that before.
    const before = { cp: 150, moves: 'g1g7' };
    const mated = { mate: -1, moves: 'h8h7 g2g7' };
    expect(checked('g1g2', before, mated, { fen }).isBlunder).toBe(false);
  });
});

describe('a move that gives away a piece', () => {
  // White is a queen up here as well.
  const fen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const moves = 'g1f3 h7h6 f3g5';
  const before = { cp: 900, moves: 'd2d4 d7d6' };
  const strength = 1100;

  test('is a blunder from 5 points on', () => {
    const after = { cp: -710, moves: 'h6g5 d2d4 g8f6 b1c3 b8c6' };
    const { isBlunder, points } = checked(moves, before, after, { fen, strength });
    expect(points).toBeCloseTo(5.3, 1);
    expect(isBlunder).toBe(true);
  });

  test('is none below that, as with a good sacrifice', () => {
    const after = { cp: -725, moves: 'h6g5 d2d4 g8f6 b1c3 b8c6' };
    const { isBlunder, points } = checked(moves, before, after, { fen, strength });
    expect(points).toBeCloseTo(4.8, 1);
    expect(isBlunder).toBe(false);
  });

  test('is none if the pieces are only exchanged', () => {
    const exchange = 'd2d4 g8f6 c1g5 h7h6 g5f6';
    const after = { cp: 100, moves: 'e7f6 e2e4 d7d6 b1c3 f8e7' };
    const { isBlunder, points } = checked(exchange, { cp: 100, moves: 'g5h4 g7g5' }, after, {
      strength,
    });
    expect(points).toBeCloseTo(9, 0);
    expect(isBlunder).toBe(false);
  });

  test('is none if it only costs two pawns', () => {
    const rook = '4k3/8/8/8/8/8/PPr5/7K w - - 0 1';
    const after = { cp: 500, moves: 'c2b2 g1f1 b2a2 f1g1 a2a3 g1f1 a3a4' };
    const { isBlunder, points } = checked('h1g1', { cp: -300, moves: 'b2b4 c2a2' }, after, {
      fen: rook,
      strength,
    });
    expect(points).toBeCloseTo(7.9, 1);
    expect(isBlunder).toBe(false);
  });
});

describe('a move in a game that is already decided', () => {
  const fen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  test('is no blunder, even if it gives away a piece', () => {
    const before = { cp: 1400, moves: 'd2d4 d7d6' };
    const after = { cp: -645, moves: 'h6g5 d2d4 g8f6 b1c3 b8c6' };
    const at = (strength: number) =>
      checked('g1f3 h7h6 f3g5', before, after, { fen, strength }).isBlunder;
    // 99.4 and 91.1 of a hundred
    expect(at(2200)).toBe(false);
    // For a weak player nothing is decided yet.
    expect(at(1100)).toBe(true);
  });

  test('is no blunder, even if the opponent can give mate now', () => {
    const before = { cp: -700, moves: 'e2e4 d7d5' };
    const after = { mate: 1, moves: 'd8h4' };
    expect(checked('f2f3 e7e5 g2g4', before, after, { strength: 2200 }).isBlunder).toBe(false);
  });
});

describe('a move that makes up for a blunder', () => {
  const makesUp = (...about: Parameters<typeof asked>) => isGood(...asked(...about));
  const moves = 'e2e4 e7e5 g1f3 b8c6 f1c4';
  const even = { cp: 0, moves: 'f1b5 a7a6' };

  test.each([
    { strength: 1100, enough: 89, tooMuch: 90 },
    { strength: 1500, enough: 59, tooMuch: 60 },
    { strength: 2200, enough: 44, tooMuch: 45 },
  ])('gives away 4 points at most, for a player of $strength', ({ strength, enough, tooMuch }) => {
    // The best move holds 50 of a hundred. In hundredths of a pawn, 46 is between these two.
    const after = (cp: number) => makesUp(moves, even, { cp, moves: 'g8f6 d2d3' }, { strength });
    expect(after(enough)).toBe(true);
    expect(after(tooMuch)).toBe(false);
  });

  test('may be the first choice, even if the engine changes its mind after it', () => {
    const after = { cp: 200, moves: 'g8f6 d2d3' };
    expect(makesUp(moves, { cp: 0, moves: 'f1c4 g8f6' }, after)).toBe(true);
    expect(makesUp(moves, even, after)).toBe(false);
  });

  test('may give mate, even if the engine has not seen that', () => {
    const mates = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7';
    expect(makesUp(mates, { cp: 150, moves: 'g1f3 g8f6' }, undefined)).toBe(true);
  });

  test('may be a draw where there is hardly more to have, but not where a win is thrown away', () => {
    // The king in the corner has no square left, and nothing attacks it.
    const stalemate = { fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1' };
    const from = (cp: number) => makesUp('g1g6', { cp, moves: 'g1g7' }, undefined, stalemate);
    expect(from(59)).toBe(true);
    expect(from(60)).toBe(false);
  });
});
