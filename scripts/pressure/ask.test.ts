import { describe, expect, test } from 'vitest';
import type { Line } from '../../src/board/line';
import type { ComparingEngine, Score } from '../../src/engine/engine';
import { allMoves, engineThat, move } from '../../src/game/game.test-support';
import { askForCurve, askForThreats, write } from './ask';
import { readMoves } from './games';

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
  const engine: Pick<ComparingEngine, 'bestMoves'> = {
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

describe('for the curve, the engine looks as in the app', () => {
  /** An engine that finds these scores for White, from the start on, for each number of positions. */
  function finding(
    finds: Record<number, number[]>,
    best: Record<number, string> = {},
    asked: number[] = [],
  ) {
    const bestMoves: ComparingEngine['bestMoves'] = async (line, _, nodes, signal) => {
      if (signal?.aborted) return [];
      asked.push(nodes);
      const { ply, position } = line as Line;
      const cp = finds[nodes]?.[ply];
      // At a single position there is nothing to find. That only loads the engine.
      if (cp === undefined) return [];
      const moves = [move(best[ply] ?? allMoves(position)[0]!)];
      return [{ score: { cp: ply % 2 ? -cp : cp }, moves }];
    };
    return engineThat(bestMoves, bestMoves);
  }

  const game = readMoves('1. e4 e5 2. Nf3 Qh4 3. Nc3');

  test('longer before and after every move that seems wrong', async () => {
    const engine = finding({
      100000: [30, 30, 30, 30, 800, 0],
      1000000: [31, 32, 33, 34, 790, 5],
    });
    expect(await askForCurve(game, engine)).toBe('30 30 34 790 5');
  });

  test('and again if that makes another one seem wrong', async () => {
    const engine = finding({
      100000: [30, 30, 30, -400, -400, -400],
      1000000: [31, 32, 500, -390, 35, 36],
    });
    expect(await askForCurve(game, engine)).toBe('32 500 -390 -400 -400');
  });

  test('and as if the player had White, whose moves it takes more seriously', async () => {
    // The engine would have made the same move, but after it everything looks worse.
    const white = finding(
      { 100000: [30, 30, 30, -400, -400, -400], 1000000: [31, 32, 33, 34, 35, 36] },
      { 2: 'g1f3' },
    );
    expect(await askForCurve(game, white)).toBe('30 33 34 -400 -400');
    const black = finding(
      { 100000: [30, 30, 30, 30, 800, 800], 1000000: [31, 32, 33, 34, 35, 36] },
      { 3: 'd8h4' },
    );
    expect(await askForCurve(game, black)).toBe('30 30 30 800 800');
  });

  test('and as if they were as strong as somebody new', async () => {
    const engine = finding({
      100000: [30, 30, -825, -3357, -950, -3357],
      1000000: [31, 32, -820, -3300, -940, -3300],
    });
    // From 1800 on, White's second move would not cost enough. Below 1500, the third one would, too.
    expect(await askForCurve(game, engine)).toBe('30 -820 -3300 -950 -3357');
  });

  test('but not for why a move was a blunder', async () => {
    const asked: number[] = [];
    const finds = { 100000: [30, 30, 30, 30, 800, 0], 1000000: [31, 32, 33, 34, 790, 5] };
    // At the end, White could have taken the queen. To say so, it would have to look even longer.
    await askForCurve(game, finding(finds, { 4: 'f3h4' }, asked));
    await new Promise((later) => setTimeout(later));
    expect(Math.max(...asked)).toBe(1000000);
  });

  test('and gives up if it does not work', async () => {
    await expect(askForCurve(game, finding({}))).rejects.toThrow('The engine does not work');
  });
});
