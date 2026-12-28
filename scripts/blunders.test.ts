import { describe, expect, test } from 'vitest';
import type { Line } from '../src/board/line';
import type { ComparingEngine } from '../src/engine/engine';
import { readFinding } from '../src/why/cases.test-support';
import { isEnough, judge, type Row, tally } from './blunders';

describe('a move that was drawn', () => {
  const moves = ['e4', 'e5', 'Nf3', 'Qh4', 'Nc3'].map((san) => ({ san }));
  const game = { id: 'abcdefgh', elo: { white: 1550, black: 1310 }, moves };

  /** An engine that finds these scores before and after the move, for each number of positions. */
  function engineThat(finds: Record<number, [before: number, after: number]>) {
    const asked: string[] = [];
    const engine: Pick<ComparingEngine, 'bestMoves'> = {
      bestMoves: (line, _, nodes) => {
        const { ply } = line as Line;
        asked.push(`${ply} at ${nodes}`);
        const [before, after] = finds[nodes]!;
        const found = ply === 4 ? { cp: before, moves: 'f3h4' } : { cp: after, moves: 'h4d8' };
        return Promise.resolve([readFinding(found)]);
      },
    };
    return { engine, asked };
  }

  test('is judged as in the app, and then at ten times as many positions', async () => {
    const { engine, asked } = engineThat({
      100000: [800, 0],
      1000000: [800, -40],
      10000000: [820, -60],
    });
    const row = await judge({ game, ply: 4, strength: 1200 }, engine);
    expect(row).toMatchObject({
      id: 'abcdefgh#5',
      elo: 1550,
      strength: 1200,
      move: 'b1c3',
      halts: true,
      points: 37,
      scores: [{ cp: 800 }, { cp: -40 }],
      again: { points: 36.1, scores: [{ cp: 820 }, { cp: -60 }] },
    });
    expect(asked).toContain('4 at 10000000');
    expect(asked).toHaveLength(6);
  });

  test('that is far from a blunder is looked at again in a tenth of the time', async () => {
    const { engine, asked } = engineThat({ 100000: [10, 10], 1000000: [20, 0] });
    const row = await judge({ game, ply: 4, strength: 1200 }, engine);
    expect(row).toMatchObject({ halts: false, points: 1.3, again: { points: 1.3 } });
    expect(asked).toEqual(['4 at 100000', '5 at 100000', '4 at 1000000', '5 at 1000000']);
  });
});

describe('the sum of all moves', () => {
  const row = (halts: boolean, again: number, strength = 0): Row => ({
    id: '',
    elo: 1000,
    strength,
    fen: '',
    move: '',
    halts,
    points: 20,
    scores: [],
    again: { points: again, scores: [] },
  });

  test('a halt has no ground below 10 points, and a blunder of 30 must not be missed', () => {
    const rows = [
      ...[9.9, 10, 30, 45].map((points) => row(true, points)),
      ...[29, 30].map((points) => row(false, points)),
    ];
    expect(tally(rows)).toEqual({ moves: 6, halts: 4, unfounded: 1, grave: 3, missed: 1 });
  });

  test('it goes on until there are enough of everything', () => {
    const wanted = { moves: 4, halts: 2, grave: 1 };
    const rows = [row(true, 40), row(false, 0), row(true, 12)];
    expect(isEnough(rows, wanted)).toBe(false);
    expect(isEnough([...rows, row(false, 0)], wanted)).toBe(true);
    expect(isEnough([row(true, 40), row(false, 0), row(false, 0), row(false, 0)], wanted)).toBe(
      false,
    );
  });
});
