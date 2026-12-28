import { makeUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { ComparingEngine, Finding, Score } from '../engine/engine';
import { lot } from '../session/lot';
import { allMoves, begin, engineThat, move, play } from './game.test-support';
import { choose, moveOf, opponents, type Opponent } from './opponents';

/** The line after these moves from the start of a game. */
const after = (moves: string) => play(begin('white'), moves).line;
const start = begin('white').line;
/** The first eight half-moves are over, and nobody has taken anything. */
const later = after('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6');

const skilled = (skill: number): Opponent => ({ kind: 'skilled', skill });
const careful = opponents.filter(({ kind }) => kind !== 'careless');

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

describe('an opponent who is careless', () => {
  // A move becomes e times as rare with every pawn that it loses.
  const careless: Opponent = { kind: 'careless', carelessness: 100 };

  /**
   * Of the best move and one that loses so much, the opponent makes the one with more luck. Drawing
   * 1/e means no luck at all, and drawing 0.6922, which is e to the power of -1/e, is worth a pawn.
   */
  const dares = (loss: number, line = start) => {
    const two = found(['e2e4', 50], ['a2a3', 50 - loss]);
    return makeUci(choose(careless, line, two, numbers(1 / Math.E, 0.6922))!) === 'a2a3';
  };

  test('needs luck for a worse move, and the more so the more it loses', () => {
    expect([90, 99, 101, 110].map((loss) => dares(loss))).toEqual([true, true, false, false]);
  });

  test('makes a move half as often if it loses 0.69 pawns more', () => {
    const three = found(['e2e4', 0], ['d2d4', 0], ['a2a3', -69]);
    const times = [0, 0, 0];
    for (let game = 0; game < 5000; game++) {
      const chosen = choose(careless, start, three, (index) => lot(`game ${game} ${index}`))!;
      times[three.findIndex(({ moves }) => moves[0]!.to === chosen.to)]!++;
    }
    // Twice, twice and once in five games. That one is off by more than 140 happens once in 10,000.
    for (const [i, expected] of [2000, 2000, 1000].entries()) {
      expect(Math.abs(times[i]! - expected), `${times}`).toBeLessThan(140);
    }
  });

  test('looks twenty times as closely when something of its own has just been taken', () => {
    const taken = after('e2e4 d7d5 g1f3 d5e4');
    expect([4, 6].map((loss) => dares(loss, taken))).toEqual([true, false]);
    // It has taken something itself, and so has nothing to take back.
    const taking = after('e2e4 d7d5 e4d5 a7a6');
    expect([90, 110].map((loss) => dares(loss, taking))).toEqual([true, false]);
    const inPassing = after('e2e4 a7a6 e4e5 a6a5 d2d4 a5a4 b2b4 a4b3');
    expect([4, 6].map((loss) => dares(loss, inPassing))).toEqual([true, false]);
  });

  test('may even miss a mate, because no loss counts for more than twenty pawns', () => {
    // Drawing 0.99999999793 is worth 20 pawns: e to the power of -e to the power of -20
    const mate = found(['d8h4', { mate: 1 }], ['a7a6', 0]);
    const drawn = (luck: number) => numbers(1 / Math.E, Math.exp(-Math.exp(-luck)));
    expect(makeUci(choose(careless, start, mate, drawn(19.9))!)).toBe('d8h4');
    expect(makeUci(choose(careless, start, mate, drawn(20.1))!)).toBe('a7a6');
  });
});

test('even the weakest opponent usually takes back', () => {
  // A knight has taken a pawn. If White takes it, all is well, and any other move loses the pawn.
  const line = after('e2e4 e7e5 g1f3 g8f6 b1c3 f6e4');
  const others = allMoves(line.position).filter((uci) => uci !== 'c3e4');
  const all = found(['c3e4', 60], ...others.map((uci): [string, number] => [uci, -240]));
  const lots = Array.from({ length: 1000 }, (_, i) => `game ${i}`);
  const back = lots.filter((one) => {
    const chosen = choose(opponents[0]!, line, all, (index) => lot(`${one} ${index}`))!;
    return makeUci(chosen) === 'c3e4';
  });
  expect(others).toHaveLength(29);
  expect(back.length).toBeGreaterThan(600);
});

describe('in the first eight half-moves', () => {
  // The best moves are close together, as they often are at the start.
  const many = found(['e2e4', 50], ['d2d4', 45], ['g1f3', 30], ['c2c4', 20], ['a2a3', 19]);

  test('the careful ones make one of the moves that are hardly worse than the best', () => {
    for (const opponent of careful) {
      for (const line of [start, later.back()]) {
        const chosen = [0, 1, 2, 3, 4].map((lucky) =>
          makeUci(choose(opponent, line, many, (i) => (i === lucky ? 0.9 : i / 10))!),
        );
        // The last one is worse by more than 0.3 pawns, so its luck goes to the one before it.
        expect(chosen).toEqual(['e2e4', 'd2d4', 'g1f3', 'c2c4', 'c2c4']);
      }
    }
  });

  test('nobody misses a mate for the sake of variety', () => {
    const mate = found(['d8h4', { mate: 1 }], ['b8c6', { mate: 5 }], ['d7d5', 400]);
    for (const opponent of careful) {
      expect(makeUci(choose(opponent, start, mate, (i) => i / 10)!)).toBe('d8h4');
    }
  });
});

describe('later on, with a skill level of Stockfish', () => {
  const four = found(['e2e4', 50], ['d2d4', 40], ['g1f3', 10], ['a2a3', -40]);

  /**
   * Worked out by hand from the rule of Stockfish. The lowest level goes 120 of 128 steps towards the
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
  ])('the lowest one draws $drawn and plays $chosen', ({ drawn, chosen }) => {
    expect(makeUci(choose(skilled(0), later, four, numbers(...drawn))!)).toBe(chosen);
  });

  test('luck moves no move further up than the worst one is behind', () => {
    // These come to 50, 49.6875, 49.375 and 48.75, and chance adds 120 of 128 parts of 20 at most.
    const close = found(['e2e4', 50], ['d2d4', 45], ['g1f3', 40], ['a2a3', 30]);
    const chosen = (...drawn: number[]) =>
      makeUci(choose(skilled(0), later, close, numbers(...drawn))!);
    // 51.88 to 51.75, and then 51.88 to 51.94
    expect(chosen(0.1, 0.11, 0, 0)).toBe('e2e4');
    expect(chosen(0.1, 0.12, 0, 0)).toBe('d2d4');
  });

  test('a higher one needs more luck for a worse move', () => {
    // With 120 of 128 it was 56.56 to 57.25. With 104 of 128 it is 55.69 to 54.95.
    const drawn = numbers(0.1, 0.12, 0, 0);
    expect(makeUci(choose(skilled(0), later, four, drawn)!)).toBe('d2d4');
    expect(makeUci(choose(skilled(8), later, four, drawn)!)).toBe('e2e4');
    // So much luck does it: 55.69 to 55.52, and then 55.69 to 55.86
    expect(makeUci(choose(skilled(8), later, four, numbers(0.1, 0.13, 0, 0))!)).toBe('e2e4');
    expect(makeUci(choose(skilled(8), later, four, numbers(0.1, 0.136, 0, 0))!)).toBe('d2d4');
  });

  test('nobody gives a mate away for pawns', () => {
    const mate = found(['h5f7', { mate: 1 }], ['h5e5', 900], ['c4f7', 300], ['h5g5', -200]);
    for (const opponent of careful) {
      expect(makeUci(choose(opponent, later, mate, numbers(0, 0.999, 0.999, 0.999))!)).toBe('h5f7');
    }
  });

  test('nobody lets themselves be mated if there is another way', () => {
    const lost = found(['g8h8', -900], ['g8f8', { mate: -3 }], ['f7f6', { mate: -1 }]);
    for (const opponent of careful) {
      expect(makeUci(choose(opponent, later, lost, numbers(0, 0.999, 0.999))!)).toBe('g8h8');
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

  test('all moves or a few, so far ahead at most, and with the whole game each time', async () => {
    const { asked, engine } = listening(found(['g8f6', 0]));
    const { signal } = new AbortController();
    const longer = game.play(move('g8f6')).play(move('e1h1'));
    for (const line of [game, longer]) {
      for (const opponent of opponents) await moveOf(opponent, line, 'a', engine, signal);
    }
    expect(asked.map(([line, count, nodes, , depth]) => ({ line, count, nodes, depth }))).toEqual([
      // In the first eight half-moves, everybody draws from all moves.
      ...Array.from({ length: 4 }, () => ({
        line: game,
        count: Infinity,
        nodes: 250_000,
        depth: 2,
      })),
      { line: game, count: Infinity, nodes: 250_000, depth: 2 },
      { line: game, count: Infinity, nodes: 250_000, depth: 4 },
      { line: game, count: Infinity, nodes: 250_000, depth: 6 },
      { line: game, count: Infinity, nodes: 1_000_000, depth: undefined },
      // Later on, only the careless ones still draw from all moves.
      ...Array.from({ length: 4 }, () => ({
        line: longer,
        count: Infinity,
        nodes: 250_000,
        depth: 2,
      })),
      { line: longer, count: 4, nodes: 250_000, depth: 2 },
      { line: longer, count: 4, nodes: 250_000, depth: 4 },
      { line: longer, count: 4, nodes: 250_000, depth: 6 },
      { line: longer, count: 1, nodes: 1_000_000, depth: undefined },
    ]);
    for (const [, , , asker] of asked) expect(asker).toBe(signal);
  });

  test('without an answer there is no move', async () => {
    const { engine } = listening([]);
    for (const opponent of opponents) {
      expect(await moveOf(opponent, game, 'a', engine)).toBeUndefined();
    }
  });
});

test('the lot of the game and the moves so far decide, and nothing else', async () => {
  const all = found(['e2e4', 0], ['d2d4', 0], ['g1f3', 0], ['c2c4', 0], ['b1c3', 0], ['e2e3', 0]);
  const engine = engineThat(async () => all);
  const chosen = async (lot: string, line = start) =>
    makeUci((await moveOf(skilled(0), line, lot, engine))!);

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
