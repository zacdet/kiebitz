import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { ComparingEngine, Finding, Score } from '../engine/engine';
import { begin, engineThat, move, play } from './game.test-support';
import { choose, moveOf, opponents } from './opponents';

const [first, second, third] = opponents;

/** What the engine finds, from the best move on down. */
const found = (...all: [string, Score | number][]): Finding[] =>
  all.map(([uci, score]) => ({
    moves: [move(uci)],
    score: typeof score === 'number' ? { cp: score } : score,
  }));

/** Draws these numbers, one for each move. */
const numbers =
  (...all: number[]) =>
  (i: number) =>
    all[i]!;

describe('in the first eight half-moves', () => {
  // The best moves are close together, as they often are at the start.
  const many = found(['e2e4', 50], ['d2d4', 45], ['g1f3', 30], ['c2c4', 20], ['a2a3', 19]);

  test('everybody makes one of the moves that are hardly worse than the best', () => {
    for (const opponent of opponents) {
      for (const ply of [0, 7]) {
        const chosen = [0, 1, 2, 3, 4].map((lucky) =>
          makeUci(choose(opponent, many, ply, (i) => (i === lucky ? 0.9 : i / 10))!),
        );
        // The last one is worse by more than 0.3 pawns, so its luck goes to the one before it.
        expect(chosen).toEqual(['e2e4', 'd2d4', 'g1f3', 'c2c4', 'c2c4']);
      }
    }
  });

  test('nobody misses a mate for the sake of variety', () => {
    const mate = found(['d8h4', { mate: 1 }], ['b8c6', { mate: 5 }], ['d7d5', 400]);
    for (const opponent of opponents) {
      expect(makeUci(choose(opponent, mate, 3, (i) => i / 10)!)).toBe('d8h4');
    }
  });
});

describe('later on', () => {
  const PLY = 8;
  const four = found(['e2e4', 50], ['d2d4', 40], ['g1f3', 10], ['a2a3', -40]);

  /**
   * Worked out by hand from the rule of Stockfish. The first one goes 120 of 128 steps towards the
   * best move, so these moves come to 50, 49.375, 47.5 and 44.375. By chance, each gets up to 120 of
   * 128 parts of 70 on top of that, which is 65.625.
   */
  test.each([
    { drawn: [0, 0, 0, 0], chosen: 'e2e4' },
    // 56.56 to 55.94, and then 56.56 to 57.25
    { drawn: [0.1, 0.1, 0, 0], chosen: 'e2e4' },
    { drawn: [0.1, 0.12, 0, 0], chosen: 'd2d4' },
    // 53.28 to 52.75, and then 53.28 to 54.06
    { drawn: [0.05, 0, 0.08, 0], chosen: 'e2e4' },
    { drawn: [0.05, 0, 0.1, 0], chosen: 'g1f3' },
    { drawn: [0.5, 0.5, 0.5, 0.999], chosen: 'a2a3' },
  ])('the first one draws $drawn and plays $chosen', ({ drawn, chosen }) => {
    expect(makeUci(choose(first!, four, PLY, numbers(...drawn))!)).toBe(chosen);
  });

  test('a stronger one needs more luck for a worse move', () => {
    // With 120 of 128 it was 56.56 to 57.25. With 104 of 128 it is 55.69 to 54.95.
    const drawn = numbers(0.1, 0.12, 0, 0);
    expect(makeUci(choose(first!, four, PLY, drawn)!)).toBe('d2d4');
    expect(makeUci(choose(third!, four, PLY, drawn)!)).toBe('e2e4');
    // So much luck does it: 55.69 to 55.52, and then 55.69 to 55.86
    expect(makeUci(choose(third!, four, PLY, numbers(0.1, 0.13, 0, 0))!)).toBe('e2e4');
    expect(makeUci(choose(third!, four, PLY, numbers(0.1, 0.136, 0, 0))!)).toBe('d2d4');
  });

  test('nobody gives a mate away for pawns', () => {
    const mate = found(['h5f7', { mate: 1 }], ['h5e5', 900], ['c4f7', 300], ['h5g5', -200]);
    for (const opponent of [first!, second!, third!]) {
      expect(makeUci(choose(opponent, mate, PLY, numbers(0, 0.999, 0.999, 0.999))!)).toBe('h5f7');
    }
  });

  test('nobody lets themselves be mated if there is another way', () => {
    const lost = found(['g8h8', -900], ['g8f8', { mate: -3 }], ['f7f6', { mate: -1 }]);
    for (const opponent of [first!, second!, third!]) {
      expect(makeUci(choose(opponent, lost, PLY, numbers(0, 0.999, 0.999))!)).toBe('g8h8');
    }
  });
});

describe('what the engine is asked', () => {
  /** An engine that always finds the same, and what somebody has asked it. */
  function listening(answer: Finding[]) {
    const asked: Parameters<ComparingEngine['bestMoves']>[] = [];
    const engine = engineThat(async (...question) => {
      asked.push(question);
      return answer;
    });
    return { asked, engine };
  }
  const game = play(begin('white'), 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4').line;

  test('all moves at first, then a few, and with the whole game each time', async () => {
    const { asked, engine } = listening(found(['g8f6', 0]));
    const { signal } = new AbortController();
    const later = game.play(move('g8f6')).play(move('e1h1'));
    for (const line of [game, later]) {
      for (const opponent of opponents) await moveOf(opponent, line, 'a', engine, signal);
    }
    expect(asked.map(([line, count, , , depth]) => ({ line, count, depth }))).toEqual([
      { line: game, count: Infinity, depth: 1 },
      { line: game, count: Infinity, depth: 4 },
      { line: game, count: Infinity, depth: 9 },
      { line: game, count: Infinity, depth: undefined },
      { line: later, count: 4, depth: 1 },
      { line: later, count: 4, depth: 4 },
      { line: later, count: 4, depth: 9 },
      { line: later, count: 1, depth: undefined },
    ]);
    for (const [, , nodes, asker] of asked) {
      expect(nodes, 'a depth alone may take for ever').toBeLessThanOrEqual(1_000_000);
      expect(asker).toBe(signal);
    }
  });

  test('without an answer there is no move', async () => {
    const { engine } = listening([]);
    expect(await moveOf(first!, game, 'a', engine)).toBeUndefined();
  });
});

test('the lot of the game and the moves so far decide, and nothing else', async () => {
  const all = found(['e2e4', 0], ['d2d4', 0], ['g1f3', 0], ['c2c4', 0], ['b1c3', 0], ['e2e3', 0]);
  const engine = engineThat(async () => all);
  const start = begin('black').line;
  const chosen = async (lot: string, line = start) =>
    makeUci((await moveOf(first!, line, lot, engine))!);

  const lots = Array.from({ length: 600 }, (_, i) => `game ${i}`);
  const moves = await Promise.all(lots.map((lot) => chosen(lot)));
  expect(await Promise.all(lots.map((lot) => chosen(lot)))).toEqual(moves);
  for (const [move] of all.map(({ moves }) => moves)) {
    // Each of the six has the same chance. That one is off by more than 40 happens once in 80,000.
    const times = moves.filter((one) => one === makeUci(move!)).length;
    expect(Math.abs(times - 100), makeUci(move!)).toBeLessThan(40);
  }

  const next = play(begin('black'), 'e2e4 e7e5').line;
  const later = await Promise.all(lots.map((lot) => chosen(lot, next)));
  const same = later.filter((one, i) => one === moves[i]).length;
  expect(Math.abs(same - 100), 'the next move is a new draw').toBeLessThan(40);
});
