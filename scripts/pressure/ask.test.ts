import { describe, expect, test } from 'vitest';
import type { Line } from '../../src/board/line';
import type { ComparingEngine, Score } from '../../src/engine/engine';
import { askForCurve, askForThreats, write } from './ask';
import { readMoves } from './games';

type Asking = Pick<ComparingEngine, 'bestMoves'>;

test('what the engine finds for the side to move is written down for White', () => {
  const found = (score: Score) => ({ score, moves: [] });
  expect(write(found({ cp: 31 }), 'white')).toBe('31');
  expect(write(found({ cp: 31 }), 'black')).toBe('-31');
  expect(write(found({ cp: 0 }), 'black')).toBe('0');
  expect(write(found({ mate: 4 }), 'white')).toBe('#4');
  expect(write(found({ mate: 4 }), 'black')).toBe('#-4');
  expect(write(undefined, 'white')).toBe('?');
});

test('asks after every half-move, and then as if the same side could move again, but not after a check', async () => {
  const asked: number[] = [];
  /** For the side to move, it is one hundredth of a pawn better every time. */
  const engine: Asking = {
    bestMoves: (_, __, nodes) => {
      asked.push(nodes);
      return Promise.resolve([{ score: { cp: asked.length }, moves: [] }]);
    },
  };
  const game = readMoves('1. e4 f6 2. Qh5+ g6');
  expect(await askForThreats(game, engine)).toEqual({
    // Black is to move after the first half-move and after the third.
    played: '-1 2 -3 4',
    again: '5 -6 ? -7',
  });
  // Otherwise one of the two would see more than the other.
  expect(new Set(asked)).toEqual(new Set([100000]));
});

describe('for the curve, the engine looks', () => {
  /** An engine that finds these scores for White, from the start on, for each number of positions. */
  function engineThat(finds: Record<number, number[]>) {
    const longer: number[] = [];
    const engine: Asking = {
      bestMoves: (line, _, nodes) => {
        const { ply } = line as Line;
        if (nodes === 1000000) longer.push(ply);
        const cp = finds[nodes]![ply]!;
        return Promise.resolve([{ score: { cp: ply % 2 ? -cp : cp }, moves: [] }]);
      },
    };
    return { engine, longer };
  }

  const game = readMoves('1. e4 e5 2. Nf3 Qh4 3. Nc3');

  test('longer before and after every move that seems wrong', async () => {
    const { engine, longer } = engineThat({
      100000: [30, 30, 30, 30, 800, 0],
      1000000: [31, 32, 33, 34, 790, 5],
    });
    expect(await askForCurve(game, engine)).toBe('30 30 34 790 5');
    expect(longer).toEqual([3, 4, 5]);
  });

  test('and again if that makes another one seem wrong', async () => {
    const { engine, longer } = engineThat({
      100000: [30, 30, 30, -400, -400, -400],
      1000000: [31, 32, 500, -390, 35, 36],
    });
    expect(await askForCurve(game, engine)).toBe('32 500 -390 -400 -400');
    expect(longer).toEqual([2, 1, 3]);
  });

  test('only for a moment where nothing seems wrong', async () => {
    const { engine, longer } = engineThat({ 100000: [30, 35, 28, 33, 25, 31] });
    expect(await askForCurve(game, engine)).toBe('35 28 33 25 31');
    expect(longer).toEqual([]);
  });
});
