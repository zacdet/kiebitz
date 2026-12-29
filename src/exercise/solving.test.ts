import { makeFen } from 'chessops/fen';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NODES, type Engine, type Finding } from '../engine/engine';
import { mistakes } from '../practice/mistakes';
import { standing } from '../practice/standing';
import type { Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';
import { assess } from '../rating/rating';
import { askAbout, type Ask } from '../why/ask';
import allCases from '../why/cases.json';
import {
  gameUpTo,
  readFinding,
  saidAbout,
  saidAtReply,
  type Case,
} from '../why/cases.test-support';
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

const asking =
  (engine: Engine, about = askAbout): Ask =>
  (question, signal, tell) =>
    about(question, engine, signal, tell);

function begin(puzzle: Parameters<typeof Attempt.at>[0], engine = silent) {
  const made: Made[] = [];
  const player = new Solving(Attempt.at(puzzle, undefined, 'search'), asking(engine), {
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

/** What the player does until they make the wrong move of the example. */
const failing = ({ puzzle, ply, wrong }: Case) =>
  [...puzzle.moves.split(' ').slice(0, ply), wrong].filter((_, i) => i % 2 === 1);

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

  /** The fixed puzzles that there were when the results below were written down. */
  const cases = allCases.slice(0, 46) as Case[];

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
        await moves(player, isSolved(i) ? all.filter((_, ply) => ply % 2 === 1) : failing(example));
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
    const missed = mistakes(results).filter((mistake) => 'puzzle' in mistake);
    expect(missed.map(({ puzzle }) => puzzle.id)).toEqual(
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

describe('the reason comes in time', () => {
  /** Half as fast as the engine was on a fast computer: so many positions in a millisecond. */
  const SLOW = 340;

  /** Somebody makes the wrong move of the example, and the board shows the reply to it. */
  async function fail(example: Case, speed: number) {
    const { player } = begin(puzzleOf(example), engineFor(example, speed));
    await moves(player, failing(example));
    while (player.attempt.phase !== 'reply') await vi.advanceTimersToNextTimerAsync();
    return player;
  }

  test.each(
    cases.flatMap((example) => (saidAtReply(example) ? [[example.puzzle.id, example]] : [])),
  )(
    'at %s, where what the move loses stands next to the reply for three seconds',
    async (_, example: Case) => {
      const player = await fail(example, SLOW);
      const read: { reason: unknown; ply: number }[] = [];
      while (player.attempt.phase === 'reply') {
        const { line, why } = player.attempt;
        read.push({ reason: why?.reason, ply: line.ply });
        await after(100);
      }
      const reply = read.filter(({ ply }) => ply === gameUpTo(example).ply + 1);
      const from = reply.findIndex(({ reason }) => reason);
      expect(reply.slice(from).length, 'tenths of a second').toBe(30);
      // Once it is there, it stays until the board goes back.
      const stands = read.slice(read.indexOf(reply[from]!)).map(({ reason }) => reason);
      expect(stands).toEqual(stands.map(() => saidAtReply(example)));
    },
  );

  test.each(cases.map((example) => [example.puzzle.id, example] as const))(
    'at %s, if somebody asks for the solution five seconds after the reply',
    async (_, example) => {
      const player = await fail(example, SLOW);
      await after(5000);
      player.reveal();
      while (player.attempt.phase !== 'solution') await vi.advanceTimersToNextTimerAsync();
      expect(player.attempt.why!.reason).toEqual(saidAbout(example));
      // And it stays, whatever the engine still finds.
      player.draw();
      await after(20_000);
      expect(player.attempt.why!.reason).toEqual(saidAbout(example));
    },
  );

  test.each(cases.map((example) => [example.puzzle.id, example] as const))(
    'at %s, even if that person goes on by hand at once',
    async (_, example) => {
      const player = await fail(example, SLOW);
      await after(5000);
      player.reveal();
      const start = player.attempt.line;
      player.browse(start.forward());
      player.browse(start);
      const read = [];
      for (let time = 0; time <= 5000; time += 100) {
        const { why } = player.attempt;
        if (why?.reason) read.push(why.reason);
        await after(100);
      }
      expect(player.attempt.line.ply, 'it does not go on by itself').toBe(start.ply);
      const said = saidAbout(example);
      expect(player.attempt.why!.reason).toEqual(said);
      // Nothing else has stood there before.
      expect(new Set(read)).toEqual(new Set(said ? [said] : []));
    },
  );
});

describe('nobody waits for ever', () => {
  const example = cases.find(({ puzzle }) => puzzle.id === 'W2kmg')!;

  /** An engine that finds what is written down at once, but never gets to the end of a search twice as long. */
  const withoutSecondLook: Engine = {
    search: (position, nodes) =>
      nodes === NODES
        ? engineFor(example, Infinity).search(position, nodes)
        : new Promise<undefined>(() => {}),
  };

  test('for the reason: the solution comes five seconds after the click', async () => {
    for (const isDrawing of [false, true]) {
      const { player } = begin(puzzleOf(example), withoutSecondLook);
      await moves(player, failing(example));
      await after(60_000);
      expect(player.attempt.canMove).toBe(true);
      player.reveal();
      await after(2000);
      if (isDrawing) player.draw();
      await after(2999);
      expect(player.attempt.phase).toBe('deciding');
      await after(1);
      expect(player.attempt.phase).toBe('solution');
      expect(player.attempt.why!.reason).toBe('unsure');
      // Whoever draws also stops the solution.
      const start = board(player.attempt);
      await after(60_000);
      expect(board(player.attempt) === start).toBe(isDrawing);
    }
  });

  test('for the reason, once the solution is there: five seconds after the click it is settled', async () => {
    const { player } = begin(puzzleOf(example), withoutSecondLook);
    await moves(player, failing(example));
    await after(60_000);
    player.reveal();
    await after(2000);
    player.browse(player.attempt.line.forward());
    await after(1000);
    player.browse(player.attempt.line.back());
    await after(1999);
    expect(player.attempt.phase).toBe('solution');
    expect(player.attempt.why!.reason).toBeUndefined();
    await after(1);
    expect(player.attempt.why!.reason).toBe('unsure');
  });

  test('on a slow device, where the engine never makes it in time', async () => {
    // It says nothing until it is called off.
    const slow: Engine & { hasToLoad: boolean } = {
      hasToLoad: true,
      search: (_, __, signal) =>
        new Promise((resolve) =>
          signal!.addEventListener('abort', () => {
            slow.hasToLoad = false;
            resolve(undefined);
          }),
        ),
    };
    vi.resetModules();
    const { Attempt } = await import('./attempt');
    const { Solving } = await import('./solving');
    const { askAbout } = await import('../why/ask');
    /** How long it takes until the board is back after the wrong move, and then to the solution. */
    const times = async () => {
      const attempt = Attempt.at(puzzleOf(example), undefined, 'search');
      const player = new Solving(attempt, asking(slow, askAbout), {
        onchange: () => {},
        onresult: () => {},
      });
      player.start();
      await moves(player, failing(example));
      const until = async (phase: string) => {
        const start = performance.now();
        while (player.attempt.phase !== phase) await vi.advanceTimersToNextTimerAsync();
        return performance.now() - start;
      };
      const times = [await until('player')];
      player.reveal();
      times.push(await until('solution'));
      player.end();
      return times;
    };
    expect(await times()).toEqual([5000, 5000]);
    expect(await times(), 'the engine had to be loaded').toEqual([5000, 5000]);
    // Where one pause follows another, the clock of the tests needs a millisecond for none at all.
    expect(await times()).toEqual([1001, 0]);

    // But a move that is found stays on the board for as long as any other.
    const attempt = Attempt.at(fork, undefined, 'search');
    const player = new Solving(attempt, asking(slow, askAbout), {
      onchange: () => {},
      onresult: () => {},
    });
    player.start();
    await moves(player, ['f4h5', 'f4e2']);
    await after(599);
    expect(player.attempt.phase).toBe('opponent');
    await after(1);
    expect(player.attempt.phase).toBe('player');
    await moves(player, ['e2d4', 'e2g3']);
    await after(999);
    expect(player.attempt.phase).toBe('complete');
    await after(1);
    expect(player.attempt.phase).toBe('solution');
    player.end();
  });
});

test('the opponent does not wait for a player who browses', async () => {
  const { player } = begin(fork);
  await moves(player, ['f4e2']);
  await after(500);
  player.browse(player.attempt.line.back());
  await after(99);
  expect(player.attempt.phase).toBe('opponent');
  await after(1);
  expect(player.attempt.phase).toBe('player');
  expect(player.attempt.canMove).toBe(true);
});

test('while the player looks at something else, the puzzle waits, and that time does not count', async () => {
  const { player, made } = begin(fork);
  await after(100);
  player.leave();
  await after(30_000);
  expect(player.attempt.phase).toBe('opponent');
  player.comeBack();
  await after(600);
  expect(player.attempt.phase).toBe('player');
  await after(2000);
  player.leave();
  await after(30_000);
  player.comeBack();
  await after(1000);
  player.play(move('f4h5'));
  expect(made).toMatchObject([{ solved: false, duration: 3000 }]);
});

test('every wrong move is a question to the engine, as long as nothing else has happened', async () => {
  const asked: { fen: string; signal: AbortSignal }[] = [];
  const { player } = begin(fork, {
    search: (position, _, signal) => {
      asked.push({ fen: makeFen(position.toSetup()), signal: signal! });
      return new Promise(() => {});
    },
  });
  await moves(player, ['f4h5']);
  expect(asked).toHaveLength(1);
  await after(10_000);
  expect(asked[0]!.signal.aborted, 'it goes on while the player searches').toBe(false);
  player.play(move('f4h5'));
  await after(10_000);
  expect(asked, 'the same move').toHaveLength(1);
  player.play(move('f4d3'));
  expect(asked).toHaveLength(2);
  expect(asked[1]!.fen).not.toBe(asked[0]!.fen);
  expect(asked.map(({ signal }) => signal.aborted)).toEqual([true, false]);
  player.end();
  expect(asked[1]!.signal.aborted).toBe(true);
});
