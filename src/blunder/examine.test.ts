import { INITIAL_FEN } from 'chessops/fen';
import { expect, test } from 'vitest';
import type { Line } from '../board/line';
import type { ComparingEngine } from '../engine/engine';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import { play } from '../why/play.test-support';
import { examine, examineWith, longLook, type Known } from './examine';

/** The queen on h4 hangs, and White does not take it. */
const missed = play(INITIAL_FEN, 'e2e4 e7e5 g1f3 d8h4 b1c3');

/** What the engine has found so far: before and after the move, for each number of positions. */
function knownOf(
  move: Line,
  looks: Record<number, { before?: WrittenFinding; after?: WrittenFinding }>,
): Known {
  return (line, nodes) => {
    const found = looks[nodes]?.[line.ply === move.ply ? 'after' : 'before'];
    return found && readFinding(found);
  };
}

/** What the engine has to look at next, like "4 at 100000": after how many moves, and how closely. */
function next(move: Line, known: Known): string | undefined {
  const examined = examine(move, 1500, known);
  return 'ask' in examined ? `${examined.ask.ply} at ${examined.nodes}` : undefined;
}

const seen = (cp: number, moves: string): WrittenFinding => ({ cp, moves });

test('every move gets a short look, before it and after it', () => {
  const before = seen(60, 'f3e5 h4e4');
  expect(next(missed, knownOf(missed, {}))).toBe('4 at 100000');
  expect(next(missed, knownOf(missed, { 100000: { before } }))).toBe('5 at 100000');
  const known = knownOf(missed, { 100000: { before, after: seen(-20, 'h4d8 d2d4') } });
  expect(examine(missed, 1500, known)).toMatchObject({ checked: { isBlunder: false } });
});

test('from 8 points on, only a long look decides', () => {
  // 50 before it and 41.9 after it: none yet, but close enough
  const short = { before: seen(0, 'f3h4 g8f6'), after: seen(121, 'h4d8 d2d4') };
  expect(next(missed, knownOf(missed, { 100000: short }))).toBe('4 at 1000000');
  const before = seen(800, 'f3h4 g8f6');
  expect(next(missed, knownOf(missed, { 100000: short, 1000000: { before } }))).toBe(
    '5 at 1000000',
  );
  const long = { before, after: seen(-40, 'h4d8 d2d4') };
  const known = knownOf(missed, { 100000: short, 1000000: long });
  expect(examine(missed, 1500, known)).toMatchObject({
    checked: { isBlunder: true },
    look: { before: { score: { cp: 800 } } },
  });
  // It works the other way round as well.
  const other = knownOf(missed, { 100000: long, 1000000: short });
  expect(examine(missed, 1500, other)).toMatchObject({ checked: { isBlunder: false } });
});

test('a short look is not enough for a blunder that costs fewer points', () => {
  // White is a queen up and gives away a knight, which costs a weak player 6 points.
  const fen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const move = play(fen, 'g1f3 h7h6 f3g5');
  const known = knownOf(move, {
    100000: { before: seen(900, 'd2d4 d7d6'), after: seen(-690, 'h6g5 d2d4 g8f6 b1c3 b8c6') },
  });
  expect(examine(move, 1100, known)).toMatchObject({ nodes: 1000000 });
});

test('nobody has to look at a game that is over', () => {
  const mate = play(INITIAL_FEN, 'f2f3 e7e5 g2g4 d8h4');
  const before: WrittenFinding = { mate: 1, moves: 'd8h4' };
  const known = knownOf(mate, { 100000: { before } });
  expect(examine(mate, 1500, known)).toMatchObject({ checked: { isBlunder: false } });
});

/** An engine that finds a won queen before the move and a lost pawn after it, and what it is asked. */
function askedEngine() {
  const asked: string[] = [];
  const engine: Pick<ComparingEngine, 'bestMoves'> = {
    bestMoves: (line, count, nodes, signal) => {
      const { ply, position } = line as Line;
      asked.push(`${count} after ${ply} at ${nodes}`);
      if (signal?.aborted) return Promise.resolve([]);
      const isAfter = position.turn === 'black';
      return Promise.resolve([
        readFinding(isAfter ? seen(-40, 'h4d8 d2d4') : seen(800, 'f3h4 g8f6')),
      ]);
    },
  };
  return { engine, asked };
}

test('the engine is asked until it is clear, and it hears of all moves before', async () => {
  const { engine, asked } = askedEngine();
  const examined = await examineWith(engine, missed, 1500);
  expect(examined?.checked.isBlunder).toBe(true);
  expect(asked).toEqual([
    '1 after 4 at 100000',
    '1 after 5 at 100000',
    '1 after 4 at 1000000',
    '1 after 5 at 1000000',
  ]);
});

test('if the engine does not work, nothing is clear', async () => {
  const engine = { bestMoves: () => Promise.resolve([]) };
  expect(await examineWith(engine, missed, 1500)).toBeUndefined();
  expect(await longLook(engine, missed)).toBeUndefined();
});

test('a long look asks only for what is not known yet', async () => {
  const { engine, asked } = askedEngine();
  expect(await longLook(engine, missed)).toMatchObject({
    before: { score: { cp: 800 } },
    after: { score: { cp: -40 } },
  });
  expect(asked.splice(0)).toEqual(['1 after 4 at 1000000', '1 after 5 at 1000000']);
  const known = knownOf(missed, { 1000000: { before: seen(700, 'f3h4 g8f6') } });
  expect(await longLook(engine, missed, known)).toMatchObject({
    before: { score: { cp: 700 } },
    after: { score: { cp: -40 } },
  });
  expect(asked.splice(0)).toEqual(['1 after 5 at 1000000']);
  // After a mate, there is nothing left to look at.
  const mate = play(INITIAL_FEN, 'f2f3 e7e5 g2g4 d8h4');
  const before = seen(500, 'd8h4');
  expect(await longLook(engine, mate, knownOf(mate, { 1000000: { before } }))).toEqual({
    before: readFinding(before),
  });
  expect(asked).toEqual([]);
});

test('a long look can be called off', async () => {
  const { engine } = askedEngine();
  expect(await longLook(engine, missed, undefined, AbortSignal.abort())).toBeUndefined();
});
