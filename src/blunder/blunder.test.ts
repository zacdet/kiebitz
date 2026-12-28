import { INITIAL_FEN } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { Line } from '../board/line';
import { NODES } from '../engine/engine';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { play } from '../why/play.test-support';
import { blunderOf } from './blunder';
import { GLANCE } from './examine';

/** What there is to say about the last of these moves, in the words of chess programs. */
function told(
  move: Line,
  look: { before: WrittenFinding; after?: WrittenFinding },
  /** What the engine has found after some of the moves before, with a short look. */
  known: Record<number, WrittenFinding> = {},
) {
  const { better, cost, line } = blunderOf(
    move,
    { before: readFinding(look.before), after: look.after && readFinding(look.after) },
    ({ ply }, nodes) => (nodes === GLANCE && known[ply] ? readFinding(known[ply]) : undefined),
  );
  expect(line.ply, 'the blunder is on the board').toBe(move.ply);
  expect(better.ply, 'the position before it is on the board').toBe(move.ply - 1);
  return { cost, follows: line.rest.map(makeUci), better: better.rest.map(makeUci) };
}

test('the reply takes the piece, and that costs material', () => {
  const move = play(INITIAL_FEN, 'e2e4 e7e5 g1f3 b8c6 f3g5');
  const look = {
    before: { cp: 30, moves: 'f1b5 a7a6' },
    after: { cp: 420, moves: 'd8g5 d2d4 g5g6 b1c3 g8f6 d4d5' },
  };
  const { better, cost, follows } = told(move, look);
  expect(cost).toBe('material');
  expect(follows[0]).toBe('d8g5');
  expect(better).toEqual(['f1b5']);
});

describe('a move that does not lose anything itself', () => {
  // Black has put the queen where the knight can take it, and White does not.
  const move = play(INITIAL_FEN, 'e2e4 e7e5 g1f3 d8h4 b1c3');
  const look = {
    before: { cp: 800, moves: 'f3h4 g8f6' },
    after: { cp: -40, moves: 'h4d8 d2d4 e5d4 f3d4 g8f6 f1c4' },
  };

  test('only misses a chance, if White stood as well before the blunder of Black', () => {
    // After 2. Nf3, for Black
    const { cost, follows } = told(move, look, { 3: { cp: -45, moves: 'b8c6 f1b5' } });
    expect(cost).toBe('missed');
    expect(follows[0]).toBe('h4d8');
  });

  test('makes the position worse, if White stood better before that', () => {
    expect(told(move, look, { 3: { cp: -300, moves: 'b8c6 f1b5' } }).cost).toBe('worse');
  });

  test('makes it worse as well, if nobody knows how good it was then', () => {
    expect(told(move, look).cost).toBe('worse');
  });

  test('is judged by the longer look at that position', () => {
    const found = { [GLANCE]: { cp: -300, moves: 'b8c6' }, [NODES]: { cp: -45, moves: 'b8c6' } };
    const both = { before: readFinding(look.before), after: readFinding(look.after) };
    const { cost } = blunderOf(move, both, (_line, nodes) =>
      readFinding(found[nodes as keyof typeof found]),
    );
    expect(cost).toBe('missed');
  });
});

test('the reply gives mate', () => {
  const move = play(INITIAL_FEN, 'f2f3 e7e5 g2g4');
  const look: Parameters<typeof told>[1] = {
    before: { cp: -80, moves: 'e2e4 b8c6' },
    after: { mate: 1, moves: 'd8h4' },
  };
  expect(told(move, look)).toEqual({ cost: 'mate', follows: ['d8h4'], better: ['e2e4'] });
});

test('a draw has no reply, and it costs the win', () => {
  const move = play('7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', 'g1g6');
  const { better, cost, follows } = told(move, { before: { mate: 1, moves: 'g1g7' } });
  expect(cost).toBe('draw');
  expect(follows).toEqual([]);
  expect(better).toEqual(['g1g7']);
});

test('the first move of a game can be a blunder as well', () => {
  const move = play('4k3/8/8/3p4/8/8/3P4/3RK3 w - - 0 1', 'd1c1');
  const look = {
    before: { cp: 450, moves: 'd1b1 e8d7' },
    after: { cp: 0, moves: 'd5d4 e1e2 e8d7 e2d3 d7d6' },
  };
  expect(told(move, look).cost).toBe('worse');
});
