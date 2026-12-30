import { describe, expect, test, vi } from 'vitest';
import type { Puzzle } from '../exercise/puzzle';
import { Supply } from '../exercise/supply';
import { supplyOf } from '../exercise/supply.test-support';
import type { End, RecordedAttempt } from '../game/entry';
import { begin, kept, play, readIn } from '../game/game.test-support';
import type { FromGames } from '../game/past-blunders';
import { fromLichess } from '../game/pgn.test-support';
import { summarize, type Summary } from '../game/summary';
import { blunder, DAY, START, tried } from '../practice/results.test-support';
import { barsOf, fromWeakest } from '../profile/bars';
import type { Recorded } from '../progress/progress';
import type { Area, Occasion } from '../progress/result';
import { assess } from '../rating/rating';
import { playedAt, type Solved } from './played.test-support';
import { suggest } from './suggestion';

/** The results of a round, played this many days after the start. */
const round = (
  occasion: Occasion,
  day: number,
  areas: Partial<Record<Area, Solved>>,
  rating?: number,
) => playedAt(START + day * DAY, occasion, areas, rating);

/**
 * What the app suggests some days after the start. If nothing else is said, it knows no puzzles, and
 * there were no blunders in any game.
 */
const after = (
  days: number,
  results: Recorded[],
  supply = supplyOf([]),
  fromGames: FromGames = { blunders: [], attempts: [] },
) => suggest(results, START + days * DAY, supply, undefined, async () => fromGames);

test('without any results, it is the test', async () => {
  expect(await after(0, [])).toEqual({ kind: 'test' });
});

test('after an interruption, it is the rest of the test', async () => {
  const results = round({ kind: 'test', round: 'test' }, 0, { tactics: [2, 3], endgame: [1, 2] });
  expect(await after(1, results)).toEqual({ kind: 'test', left: 15 });
});

test('puzzles that were solved freely are no round, so the test still comes first', async () => {
  const results = round({ kind: 'free' }, 0, { tactics: [9, 9] });
  expect(await after(1, results)).toEqual({ kind: 'test' });
});

/** A whole placement test in which all three areas went equally well. */
const wholeTestIn: Partial<Record<Area, Solved>> = {
  tactics: [4, 7],
  calculation: [4, 7],
  endgame: [3, 6],
};
const wholeTest = round({ kind: 'test', round: 'test' }, 0, wholeTestIn);

/** An exercise. If there were fewer than ten puzzles, the player has given it up. */
const exercise = (key: string, day: number, solved = 6, area: Area = 'tactics', count = 10) =>
  round({ kind: 'exercise', round: `${key} on day ${day}`, exercise: key }, day, {
    [area]: [solved, count],
  });

test('after an exercise, it is a mixed round', async () => {
  const results = [...wholeTest, ...exercise('punish', 1)];
  expect(await after(1, results)).toEqual({ kind: 'mixed' });
});

test('of two rounds in two windows, the one that was played last counts', async () => {
  const [first, ...rest] = exercise('punish', 1);
  // It began before the mixed round and ended after it.
  const between = round({ kind: 'mixed', round: 'between' }, 1.5, { tactics: [5, 10] });
  const later = rest.map((result) => ({ ...result, time: result.time + DAY }));
  expect(await after(2, [...wholeTest, first!, ...between, ...later])).toEqual({ kind: 'mixed' });
});

/** A mixed round, or as many as it takes for that many puzzles. */
const mixed = (day: number, areas: Partial<Record<Area, Solved>>, rating?: number) =>
  round({ kind: 'mixed', round: `mixed on day ${day}` }, day, areas, rating);

/** What the profile says about the area that looks weakest. */
const wordOnWeakest = (results: Recorded[]) => {
  const profile = assess(results);
  return barsOf(profile)[fromWeakest(profile)[0]!].word;
};

test('after the test, it is an exercise from the area that looks weakest', async () => {
  const results = round({ kind: 'test', round: 'test' }, 0, {
    tactics: [5, 7],
    calculation: [5, 7],
    endgame: [1, 6],
  });
  expect(wordOnWeakest(results)).toBeUndefined();
  expect(await after(0, results)).toEqual({
    kind: 'exercise',
    exercise: 'pawnEndgames',
    area: 'endgame',
    why: 'looksWeakest',
  });
});

test('if it is probably weaker or a weakness, the app says the same as the profile', async () => {
  const others: Partial<Record<Area, Solved>> = { tactics: [15, 24], calculation: [15, 24] };
  const probably = mixed(1, { ...others, endgame: [8, 24] });
  expect(wordOnWeakest(probably)).toBe('probablyWeaker');
  expect(await after(1, probably)).toMatchObject({ area: 'endgame', why: 'probablyWeaker' });

  const surely = mixed(1, { ...others, endgame: [4, 24] });
  expect(wordOnWeakest(surely)).toBe('weakness');
  expect(await after(1, surely)).toMatchObject({ area: 'endgame', why: 'weakness' });
});

/**
 * What was measured in many rounds: the endgame is a weakness, calculation comes second, and the
 * rating is about this.
 */
const measured = (day: number, rating: number) =>
  mixed(day, { tactics: [16, 24], calculation: [14, 24], endgame: [4, 24] }, rating);

test('within the area, it is the exercise with the fewest attempts', async () => {
  // Above 1800, there are no exercises on strategy in between.
  const next = (...practised: Recorded[][]) =>
    after(9, [...practised.flat(), ...measured(9, 2000)]);

  const pawns = exercise('pawnEndgames', 1, 3, 'endgame');
  const rooks = exercise('rookEndgames', 2, 3, 'endgame');
  expect(await next(pawns)).toMatchObject({ exercise: 'rookEndgames' });
  // Between equal ones, it is the first in the list.
  expect(await next(pawns, rooks)).toMatchObject({ exercise: 'minorPieceEndgames' });
  // One attempt counts, even if the round was not finished.
  const minor = exercise('minorPieceEndgames', 3, 3, 'endgame').slice(0, 1);
  const queens = exercise('queenEndgames', 4, 3, 'endgame');
  const zugzwang = exercise('zugzwang', 5, 3, 'endgame');
  expect(await next(pawns, rooks, minor, queens, zugzwang)).toMatchObject({
    exercise: 'minorPieceEndgames',
  });
});

test('with fewer than six results in an area, it is tactics, and nothing is called weak', async () => {
  // Somebody has skipped the test, and all went wrong in the endgame.
  const five = mixed(1, { tactics: [6, 6], calculation: [6, 6], endgame: [0, 5] });
  expect(await after(1, five)).toEqual({
    kind: 'exercise',
    exercise: 'punish',
    area: 'tactics',
    why: 'fewResults',
  });
  const six = mixed(1, { tactics: [6, 6], calculation: [6, 6], endgame: [0, 6] });
  expect(await after(1, six)).toMatchObject({ area: 'endgame', why: 'looksWeakest' });
  // Practice does not measure.
  const practised = [...exercise('pawnEndgames', 0, 0, 'endgame'), ...five];
  expect(await after(1, practised)).toMatchObject({ area: 'tactics', why: 'fewResults' });
});

test('from 1200 to 1800, every third exercise is on strategy', async () => {
  const ratingOf = (results: Recorded[]) => Math.round(assess(results).overall.rating);
  /** Which areas come one after the other if the player does what the app suggests. */
  const areasFor = async (puzzles: number) => {
    const results = measured(0, puzzles);
    const areas: Area[] = [];
    for (let day = 1; day <= 6; day++) {
      const next = await after(day, results);
      if (next.kind !== 'exercise') throw new Error(`${next.kind} on day ${day}`);
      areas.push(next.area);
      results.push(...exercise(next.exercise, day, 3, next.area));
      results.push(...round({ kind: 'mixed', round: `${day}` }, day + 0.5, { strategy: [1, 2] }));
    }
    return { rating: ratingOf(measured(0, puzzles)), areas };
  };
  const without = Array(6).fill('endgame');
  const withStrategy = ['endgame', 'endgame', 'strategy', 'endgame', 'endgame', 'strategy'];
  expect(await areasFor(1217)).toEqual({ rating: 1199, areas: without });
  expect(await areasFor(1218)).toEqual({ rating: 1200, areas: withStrategy });
  expect(await areasFor(1823)).toEqual({ rating: 1800, areas: withStrategy });
  expect(await areasFor(1824)).toEqual({ rating: 1801, areas: without });
});

test('an exercise on strategy the player has chosen counts as well', async () => {
  const chosen = [exercise('space', 1, 6, 'strategy'), exercise('pawnEndgames', 2, 3, 'endgame')];
  const next = (...practised: Recorded[][]) =>
    after(9, [...practised.flat(), ...measured(9, 1500)]);
  expect(await next(...chosen)).toMatchObject({ area: 'endgame' });
  // “Your mistakes” come in between and do not count.
  expect(await next(...chosen, exercise('mistakes', 2.5))).toMatchObject({ area: 'endgame' });
  // It was the last one of its area, so another one comes next there.
  const more = exercise('rookEndgames', 3, 3, 'endgame');
  expect(await next(...chosen, more)).toEqual({
    kind: 'exercise',
    exercise: 'development',
    area: 'strategy',
    why: 'strategy',
  });
});

test('after two exercises that went well, the area takes a break once', async () => {
  const next = (...practised: Recorded[][]) =>
    after(9, [...practised.flat(), ...measured(9, 2000)]);
  const pawns = (solved: number) => exercise('pawnEndgames', 1, solved, 'endgame');
  const rooks = (solved: number) => exercise('rookEndgames', 2, solved, 'endgame');

  const change = { why: 'change', from: 'endgame', area: 'calculation' };
  expect(await next(pawns(7), rooks(7))).toEqual({
    kind: 'exercise',
    exercise: 'longLines',
    ...change,
  });
  expect(await next(pawns(4), rooks(10))).toMatchObject(change);
  expect(await next(pawns(7), rooks(6))).toMatchObject({ area: 'endgame', why: 'weakness' });
  // It is back after one exercise from another area, and that one does not make up for the other.
  const lines = exercise('longLines', 3, 10, 'calculation');
  const weakness = { area: 'endgame', why: 'weakness' };
  expect(await next(pawns(7), rooks(7), lines)).toMatchObject(weakness);
  const queens = exercise('queenEndgames', 4, 7, 'endgame');
  expect(await next(lines, queens)).toMatchObject(weakness);
});

test('in a round that was given up, only the puzzles that were played count', async () => {
  const next = (pawns: Solved, rooks: Solved) =>
    after(9, [
      ...exercise('pawnEndgames', 1, pawns[0], 'endgame', pawns[1]),
      ...exercise('rookEndgames', 2, rooks[0], 'endgame', rooks[1]),
      ...measured(9, 2000),
    ]);
  expect(await next([10, 10], [3, 3])).toMatchObject({ area: 'calculation', why: 'change' });
  // Six of seven is less than two more than was to be expected.
  expect(await next([3, 3], [3, 4])).toMatchObject({ area: 'endgame', why: 'weakness' });
});

test('with too few results to compare the areas, tactics take a break as well', async () => {
  // Somebody has skipped the test and practises tactics.
  const few = mixed(9, { tactics: [2, 3], calculation: [1, 3], endgame: [2, 2] });
  const next = (punish: number, fork: number) =>
    after(9, [...exercise('punish', 1, punish), ...exercise('doubleAttack', 2, fork), ...few]);
  expect(await next(7, 7)).toEqual({
    kind: 'exercise',
    exercise: 'longLines',
    area: 'calculation',
    why: 'change',
    from: 'tactics',
  });
  expect(await next(7, 6)).toMatchObject({ area: 'tactics', why: 'fewResults' });
});

test('two exercises that went well in another area change nothing', async () => {
  const well = [...exercise('punish', 1, 10), ...exercise('defence', 2, 10)];
  expect(await after(9, [...well, ...measured(9, 2000)])).toMatchObject({
    area: 'endgame',
    why: 'weakness',
  });
});

test('without a hint, fewer puzzles are to be solved, so fewer are enough for a break', async () => {
  // Calculation is the weakness here.
  const weak = mixed(9, { tactics: [16, 24], calculation: [4, 24], endgame: [14, 24] }, 2000);
  const next = (lines: number, noHint: number) =>
    after(9, [
      ...exercise('longLines', 1, lines, 'calculation'),
      ...exercise('noHint', 2, noHint, 'calculation'),
      ...weak,
    ]);
  // Six and three are to be expected.
  expect(await next(7, 4)).toMatchObject({ area: 'endgame', why: 'change', from: 'calculation' });
  expect(await next(7, 3)).toMatchObject({ area: 'calculation', why: 'weakness' });
});

test('an exercise on strategy or an opening in between does not hide that an area went well', async () => {
  const well = [
    ...exercise('pawnEndgames', 1, 7, 'endgame'),
    ...exercise('rookEndgames', 2, 7, 'endgame'),
  ];
  for (const between of [
    exercise('space', 3, 5, 'strategy'),
    exercise('openingTactics', 3, 5, 'opening'),
  ]) {
    expect(await after(9, [...well, ...between, ...measured(9, 2000)])).toMatchObject({
      why: 'change',
      from: 'endgame',
    });
  }
});

describe('“Your mistakes”', () => {
  /** That many mistakes in a mixed round. The endgame looks weakest, but there is no word for it. */
  const missed = (count: number) =>
    mixed(0, { tactics: [9, 10], calculation: [9, 10], endgame: [12 - count, 10] });
  const fromEndgame = { kind: 'exercise', area: 'endgame', why: 'looksWeakest' };

  /** An app that knows the puzzles of these results. */
  const knowing = (results: Recorded[]) => supplyOf(results.map(({ puzzle }) => puzzle as Puzzle));

  test('come as soon as five of them are due', async () => {
    const [four, five] = [missed(4), missed(5)];
    expect(await after(3.01, four, knowing(four))).toMatchObject(fromEndgame);
    expect(await after(2.99, five, knowing(five))).toMatchObject(fromEndgame);
    expect(await after(3.01, five, knowing(five))).toEqual({ kind: 'mistakes', due: 5 });
  });

  test('take turns with the exercises, whoever has chosen them', async () => {
    const results: Recorded[] = missed(8);
    const again = { kind: 'mistakes', due: 8 };
    expect(await after(4, results, knowing(results))).toEqual(again);
    /** What comes after this exercise and a mixed round without any mistake. */
    const nextAfter = (day: number, practised: Recorded[]) => {
      results.push(...practised, ...mixed(day + 0.5, { tactics: [10, 10] }));
      return after(day + 1, results, knowing(results));
    };
    expect(await nextAfter(5, exercise('mistakes', 5, 10))).toMatchObject(fromEndgame);
    expect(await nextAfter(6, exercise('pawnEndgames', 6, 10, 'endgame'))).toEqual(again);
    // This time, the player has practised something else instead.
    expect(await nextAfter(7, exercise('openingTactics', 7, 10, 'opening'))).toEqual(again);
  });

  /** So many blunders from as many games, all on the first day. */
  const blunders = (count: number) =>
    Array.from({ length: count }, (_, i) => blunder(`${i}`, 0, i));

  test('from puzzles and from games count together', async () => {
    const four = missed(4);
    const next = (supply: Supply, count: number) =>
      after(3.01, four, supply, { blunders: blunders(count), attempts: [] });
    expect(await next(knowing(four), 0)).toMatchObject(fromEndgame);
    expect(await next(knowing(four), 1)).toEqual({ kind: 'mistakes', due: 5 });
    // The blunders are enough for a round, even if the app does not know any of the puzzles.
    expect(await next(knowing([]), 1)).toEqual({ kind: 'mistakes', due: 5 });
  });

  test('take turns with the exercises as well if all of them come from games', async () => {
    const results = missed(4);
    const fromGames = { blunders: blunders(9), attempts: [tried(blunder('0', 0, 0), true, 4)] };
    const next = (day: number) => after(day, results, knowing([]), fromGames);
    // Such a round leaves no result, but it was practice.
    expect(await next(4.5)).toEqual({ kind: 'mixed' });
    results.push(...mixed(5, { tactics: [10, 10] }));
    expect(await next(5.5)).toMatchObject(fromEndgame);
    results.push(...exercise('pawnEndgames', 6, 10, 'endgame'));
    expect(await next(6.5)).toEqual({ kind: 'mixed' });
    results.push(...mixed(7, { tactics: [10, 10] }));
    expect(await next(7.5)).toEqual({ kind: 'mistakes', due: 12 });
  });

  test('from games are not looked for as long as it cannot be their turn', async () => {
    const look = () => Promise.reject(new Error('Nobody has to wait for that'));
    const now = START + 9 * DAY;
    for (const results of [[], wholeTest.slice(0, 9), [...wholeTest, ...exercise('punish', 1)]]) {
      await suggest(results, now, supplyOf([]), undefined, look);
    }
    // After three rounds, it is a game, however many mistakes are due.
    const three = [...wholeTest, ...exercise('punish', 1), ...mixed(2, { tactics: [6, 10] })];
    const played = { games: [], attempts: [] };
    const known = async () => played;
    expect(await suggest(three, now, supplyOf([]), known, look)).toMatchObject({ kind: 'game' });
    await expect(suggest(wholeTest, now, supplyOf([]), undefined, look)).rejects.toThrow();
    // What the app knows about the games by then, it does not have to look for again.
    const lookThrough = vi.fn(async () => ({ blunders: [], attempts: [] }));
    await suggest(wholeTest, now, supplyOf([]), known, lookThrough);
    expect(lookThrough).toHaveBeenCalledWith(played);
  });

  test('that only a newer version of the app knows leave their place to the next one', async () => {
    const results = missed(8);
    expect(await after(4, results, knowing([]))).toMatchObject(fromEndgame);
    // One that it knows is enough for a round. (The last one was missed.)
    expect(await after(4, results, knowing(results.slice(-1)))).toEqual({
      kind: 'mistakes',
      due: 8,
    });
  });
});

test('if the puzzles cannot be loaded at the moment, it is not the mistakes', async () => {
  const results = mixed(0, { tactics: [0, 10], calculation: [10, 10], endgame: [10, 10] });
  const offline = new Supply([
    { area: 'tactics', from: 0, load: () => Promise.reject(new Error('offline')) },
  ]);
  expect(await after(4, results, offline)).toMatchObject({ area: 'tactics', exercise: 'punish' });
  // But one blunder is enough for a round, and it needs none of them.
  const fromGames = { blunders: [blunder('one', 0)], attempts: [] };
  expect(await after(4, results, offline, fromGames)).toEqual({ kind: 'mistakes', due: 11 });
});

test('an exercise only a newer version of the app knows is still an exercise', async () => {
  const newer = exercise('from a newer version', 3, 6, 'endgame');
  expect(await after(3, [...wholeTest, ...newer])).toEqual({ kind: 'mixed' });
  // It counts for the turn of strategy, but not as one from the endgame.
  const pawns = exercise('pawnEndgames', 2, 10, 'endgame');
  const next = (rating: number) => after(4, [...pawns, ...newer, ...measured(4, rating)]);
  expect(await next(1500)).toMatchObject({ area: 'strategy' });
  expect(await next(2000)).toMatchObject({ area: 'endgame', exercise: 'rookEndgames' });
});

test('whoever skips the test goes on with practice after the first round of their own', async () => {
  const half = wholeTest.slice(0, 9);
  for (const before of [[], half]) {
    expect(await after(1, [...before, ...mixed(1, { tactics: [2, 3] })])).toMatchObject({
      kind: 'exercise',
      why: 'fewResults',
    });
    expect(await after(1, [...before, ...exercise('punish', 1)])).toEqual({ kind: 'mixed' });
  }
  // Whoever comes back to the test and leaves it again gets the rest of it.
  const back = round({ kind: 'test', round: 'test' }, 2, { tactics: [1, 2] }).map((result) => ({
    ...result,
    puzzle: { ...result.puzzle, id: `${result.puzzle.id} later` },
  }));
  expect(await after(2, [...half, ...mixed(1, { tactics: [2, 3] }), ...back])).toEqual({
    kind: 'test',
    left: 9,
  });
});

describe('a game', () => {
  const abandoned: End = { kind: 'end', by: 'abandoned' };

  /** A game that began on this day, against an opponent whose strength is known. */
  const game = (day: number, how: string): Summary[] => {
    const goesOn = play(begin('white', { opponent: { number: 2, version: 1 } }), 'e2e4 e7e5');
    const entries = {
      'a game': goesOn.resign().entries,
      abandoned: [...goesOn.entries, abandoned],
      'read in': readIn(fromLichess, 'white'),
    }[how];
    return summarize(kept(`${day}`, entries ?? goesOn.entries, START + day * DAY));
  };

  const found = (games: Summary[]) => async () => ({ games, attempts: [] });

  /** What the app suggests after each of these steps, with one of them every day. */
  async function suggestedAfter(...steps: string[]) {
    const results: Recorded[] = [];
    const attempts: RecordedAttempt[] = [];
    let games: Summary[] = [];
    const suggested: string[] = [];
    for (const [day, step] of steps.entries()) {
      if (step === 'test')
        results.push(...round({ kind: 'test', round: 'test' }, day, wholeTestIn));
      else if (step === 'half a test') results.push(...wholeTest.slice(0, 9));
      else if (step === 'exercise') results.push(...exercise('punish', day));
      else if (step === 'mixed') results.push(...mixed(day, { tactics: [6, 10] }));
      else if (step === 'blunders')
        attempts.push(tried(blunder('before', -9), true, day, `${day}`));
      else games = [...game(day, step), ...games];
      const next = await suggest(
        results,
        START + (day + 0.5) * DAY,
        supplyOf([]),
        async () => ({ games, attempts }),
        async () => ({ blunders: [], attempts }),
      );
      suggested.push(next.kind === 'game' && next.goesOn ? 'go on' : next.kind);
    }
    return suggested;
  }

  test.each([
    [
      'comes after every three rounds, and then the round that would have been next',
      ['test', 'exercise', 'mixed', 'a game', 'exercise', 'mixed', 'exercise', 'a game', 'mixed'],
      ['exercise', 'mixed', 'game', 'exercise', 'mixed', 'exercise', 'game', 'mixed', 'exercise'],
    ],
    [
      'comes back after three more rounds, if the player prefers a round',
      ['test', 'exercise', 'mixed', 'exercise', 'mixed', 'exercise', 'mixed'],
      ['exercise', 'mixed', 'game', 'mixed', 'exercise', 'game', 'exercise'],
    ],
    [
      'comes three rounds after the last one, whenever the player has chosen that',
      ['test', 'a game', 'exercise', 'mixed', 'a game', 'exercise', 'mixed', 'exercise'],
      ['exercise', 'exercise', 'mixed', 'exercise', 'exercise', 'mixed', 'exercise', 'game'],
    ],
    [
      'counts as played if it was abandoned',
      ['test', 'exercise', 'mixed', 'abandoned', 'exercise'],
      ['exercise', 'mixed', 'game', 'exercise', 'mixed'],
    ],
    [
      'comes all the same if the player has read in one from elsewhere',
      ['test', 'exercise', 'mixed', 'read in', 'exercise', 'mixed', 'exercise'],
      ['exercise', 'mixed', 'game', 'game', 'mixed', 'exercise', 'game'],
    ],
    [
      'never comes for somebody who has only read in one from elsewhere',
      ['exercise', 'read in', 'mixed', 'exercise'],
      ['mixed', 'mixed', 'exercise', 'mixed'],
    ],
    [
      'can go on if it is not over yet',
      ['test', 'unfinished', 'exercise', 'mixed', 'exercise', 'mixed'],
      ['exercise', 'exercise', 'mixed', 'exercise', 'go on', 'exercise'],
    ],
    [
      'never comes for somebody who has neither done the test nor played',
      ['exercise', 'mixed', 'exercise', 'mixed', 'exercise', 'mixed'],
      ['mixed', 'exercise', 'mixed', 'exercise', 'mixed', 'exercise'],
    ],
    [
      'comes without the test as well, once the player has played one',
      ['exercise', 'a game', 'mixed', 'exercise', 'mixed', 'a game'],
      ['mixed', 'mixed', 'exercise', 'mixed', 'game', 'exercise'],
    ],
    [
      'comes after rounds that had nothing but blunders as well, and not again after one more',
      ['test', 'a game', 'blunders', 'mixed', 'blunders', 'blunders'],
      ['exercise', 'exercise', 'mixed', 'exercise', 'game', 'mixed'],
    ],
    ['never comes before the test', ['a game', 'half a test', 'a game'], ['test', 'test', 'test']],
  ])('%s', async (_, steps, expected) => {
    expect(await suggestedAfter(...steps)).toEqual(expected);
  });

  test('comes after three rounds, also when one of them was only finished after the last game', async () => {
    const results = [
      ...wholeTest,
      ...exercise('mistakes', 2, 1, 'tactics', 1),
      ...mixed(3, { tactics: [6, 10] }),
      ...exercise('punish', 4),
    ];
    // The first thing in that round was a blunder, and then the player has left it for a while.
    const attempts = [tried(blunder('before', -9), true, 0.5, 'mistakes on day 2')];
    const look = async () => ({ games: game(1, 'a game'), attempts });
    expect(await suggest(results, START + 5 * DAY, supplyOf([]), look)).toMatchObject({
      kind: 'game',
    });
  });

  const threeRounds = [...wholeTest, ...exercise('punish', 1), ...mixed(2, { tactics: [6, 10] })];
  const now = START + 3 * DAY;

  /** 17 of 30 puzzles with 1500 make about 1547, so 1307 in games. The next easier one has 1280. */
  const suitable = { kind: 'game', opponent: 4, goesOn: false };

  test('is against somebody who suits the player', async () => {
    expect(await suggest(threeRounds, now, supplyOf([]), found([]))).toEqual(suitable);
    // Somebody who has lost four times against the second one gets an easier one.
    const lost = [-1, -2, -3, -4].flatMap((day) => game(day, 'a game'));
    expect(await suggest(threeRounds, now, supplyOf([]), found(lost))).toEqual({
      ...suitable,
      opponent: 1,
    });
  });

  test('that is not over yet has the opponent it began with', async () => {
    expect(await suggest(threeRounds, now, supplyOf([]), found(game(-1, '')))).toEqual({
      kind: 'game',
      opponent: 2,
      goesOn: true,
    });
    // This version cannot go on with that one, so another one can begin.
    const newer = begin('white', { opponent: { number: 9, version: 2 } });
    const [cannotGoOn] = summarize(kept('x', newer.entries));
    expect(await suggest(threeRounds, now, supplyOf([]), found([cannotGoOn!]))).toEqual(suitable);
  });

  test('does not come if nobody knows which ones there were', async () => {
    expect(await after(3, threeRounds)).toMatchObject({ kind: 'exercise' });
    const suggestion = await suggest(threeRounds, now, supplyOf([]), async () => undefined);
    expect(suggestion).toMatchObject({ kind: 'exercise' });
  });

  test('does not come for rounds from a clock that was ahead, until it gets there', async () => {
    const played = game(-1, 'a game');
    const nextAt = (day: number) =>
      suggest(threeRounds, START + day * DAY, supplyOf([]), found(played));
    expect(await nextAt(-0.5)).toMatchObject({ kind: 'exercise' });
    expect(await nextAt(1.5)).toMatchObject({ kind: 'exercise' });
    expect(await nextAt(2.5)).toMatchObject({ kind: 'game' });
  });

  test('comes in spite of one from a clock that was ahead, until it gets there', async () => {
    const played = game(9, 'a game');
    const nextAt = (day: number) =>
      suggest(threeRounds, START + day * DAY, supplyOf([]), found(played));
    // It says nothing about who suits the player, either.
    expect(await nextAt(2.5)).toEqual(suitable);
    expect(await nextAt(9.5)).toMatchObject({ kind: 'exercise' });
  });

  test('is not looked for as long as it cannot be next', async () => {
    const look = () => Promise.reject(new Error('Nobody has to wait for the games'));
    for (const results of [[], wholeTest.slice(0, 9)]) {
      await suggest(results, now, supplyOf([]), look);
    }
    await expect(suggest(threeRounds, now, supplyOf([]), look)).rejects.toThrow();
  });
});
