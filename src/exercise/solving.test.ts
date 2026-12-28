import { makeFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { makeUci } from 'chessops/util';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { mistakes } from '../practice/mistakes';
import { standing } from '../practice/standing';
import type { Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';
import { assess } from '../rating/rating';
import allCases from '../why/cases.json';
import { gameUpTo, readFinding, saidAbout, type Case } from '../why/cases.test-support';
import { Attempt } from './attempt';
import { board, fork, move } from './attempt.test-support';
import { areaByThemes } from './puzzle';
import { Solving, type Made } from './solving';

const cases = allCases as Case[];

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const after = (time: number) => vi.advanceTimersByTimeAsync(time);

/** An engine that never says anything. */
const silent: Engine = { search: () => new Promise(() => {}) };

/** An engine that looks at so many positions in a millisecond, and finds what is written down. */
const engineFor = ({ after, start, deeper, ...example }: Case, speed: number): Engine => {
  const wrong = makeFen(gameUpTo(example as Case).position.toSetup());
  return {
    search(position, nodes) {
      const isAfter = makeFen(position.toSetup()) === wrong;
      const finding = isAfter ? (nodes === NODES ? after : deeper) : start;
      const { promise, resolve } = Promise.withResolvers<Finding>();
      setTimeout(() => resolve(readFinding(finding)), nodes / speed);
      return promise;
    },
  };
};

function begin(
  puzzle: Parameters<typeof Attempt.at>[0],
  engine = silent,
  mode: Parameters<typeof Attempt.at>[2] = 'search',
) {
  const made: Made[] = [];
  const player = new Solving(Attempt.at(puzzle, undefined, mode), engine, {
    onchange: () => {},
    onresult: (result) => made.push(result),
  });
  player.start();
  return { player, made };
}

const puzzleOf = ({ puzzle: { fen, moves, themes } }: Case) => ({
  fen,
  moves: moves.split(' '),
  themes: themes.split(' '),
  area: areaByThemes(themes.split(' ')),
});

/** The player makes these moves, and thinks for five seconds about each. */
async function moves(player: Solving, ucis: string[]) {
  for (const uci of ucis) {
    while (player.attempt.phase === 'opponent') await vi.advanceTimersToNextTimerAsync();
    await after(5000);
    player.play(move(uci));
  }
}

describe('what counts is settled with the first wrong move', () => {
  const occasions: Occasion[] = [
    { kind: 'exercise', round: 'a', exercise: 'punish' },
    { kind: 'mixed', round: 'b' },
    { kind: 'test', round: 'c' },
    { kind: 'free' },
  ];
  const DAY = 24 * 60 * 60 * 1000;

  /**
   * Somebody plays the fixed puzzles, and four days later once more. Some they solve, at the others
   * they make the wrong move that is written down. After that, they go on as they like.
   */
  async function play(goOn: (player: Solving, example: Case) => Promise<void>) {
    const results: Recorded[] = [];
    const solves = [(i: number) => i % 3 === 0, (i: number) => i % 5 < 2];
    for (const [pass, isSolved] of solves.entries()) {
      for (const [i, example] of cases.entries()) {
        const { player, made } = begin(puzzleOf(example));
        const { id, rating, deviation } = example.puzzle;
        const { moves: all, area } = puzzleOf(example);
        const mine = isSolved(i) ? all : [...all.slice(0, example.ply), example.wrong];
        await moves(
          player,
          mine.filter((_, ply) => ply % 2 === 1),
        );
        if (!isSolved(i)) await goOn(player, example);
        await after(60_000);
        player.end();
        for (const result of made) {
          results.push({
            ...occasions[i % 4]!,
            ...result,
            puzzle: { id, rating, deviation, area },
            version: 1,
            id: `${id} ${pass}`,
            time: pass * 4 * DAY + i * 60_000,
          });
        }
      }
    }
    return results;
  }

  const ways = {
    'goes on to the next puzzle': async () => {},
    'asks for the solution': async (player) => {
      await after(20_000);
      player.reveal();
    },
    'finds the move after all': async (player, { puzzle, ply, wrong }) => {
      await after(10_000);
      player.play(move(wrong));
      await after(10_000);
      player.hint();
      await moves(
        player,
        puzzle.moves.split(' ').filter((_, i) => i % 2 === 1 && i >= ply),
      );
    },
  } satisfies Record<string, (player: Solving, example: Case) => Promise<void>>;

  test.each(Object.entries(ways))('whoever then %s', async (_, goOn) => {
    const results = await play(goOn);
    // One for every puzzle, and never another one
    expect(results).toHaveLength(2 * cases.length);
    expect(results.map(({ solved }) => (solved ? 1 : 0)).join('')).toBe(
      '10010010010010010010010010010010010010010010011100011000110001100011000110001100011000110001',
    );
    for (const [i, { solved, wrongMove }] of results.entries()) {
      const { ply, wrong } = cases[i % cases.length]!;
      expect(wrongMove).toEqual(solved ? undefined : { ply, move: wrong });
    }

    // All of this is as it was when the solution still followed every wrong move by itself.
    const profile = assess(results);
    const rounded = Object.entries(profile).map(([area, { rating, error, count }]) => [
      area,
      ...[rating, error].map(Math.round),
      count,
    ]);
    expect(rounded).toEqual([
      ['overall', 1278, 99, 23],
      ['tactics', 1016, 197, 7],
      ['calculation', 1897, 238, 3],
      ['endgame', 1324, 119, 13],
      ['strategy', 1500, 500, 0],
    ]);
    const { tried, solved, latest } = standing('punish', results);
    expect([tried, solved]).toEqual([24, 9]);
    expect(latest.map((solved) => (solved ? 1 : 0)).join('')).toBe('00100100100011000110');
    expect(mistakes(results).map(({ puzzle }) => puzzle.id)).toEqual(
      `YWNb6 6NtaD lOBw6 BQn7c y1WjB fg9dF XbyX1 TUixM RHBpL MW8M6 gjIZO 4o16w FuoxS Ps9GL 8td4P
       7QC3z 84dS5 W2kmg u8GDF 9RXPO`.split(/\s+/),
    );
  });

  test('that is also when the time stops', async () => {
    const { player, made } = begin(fork);
    await moves(player, ['f4e2', 'e2d4']);
    expect(made).toEqual([
      // Five seconds for each move, and the opponent takes a moment in between.
      { solved: false, duration: 10_600, wrongMove: { ply: 3, move: 'e2d4' } },
    ]);
    await moves(player, ['e2g3']);
    await after(60_000);
    expect(made).toHaveLength(1);
  });
});
