import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import type { KeptEntry, RecordedEntry } from '../game/entry';
import { BrowserStorage } from '../progress/browser-storage';
import { Games } from '../progress/games';
import { barsOf } from '../profile/bars';
import { Progress, type Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';
import { assess, trailOf } from '../rating/rating';
import { exercises } from './exercises';
import { dueNow, lookThrough, mistakes, type FromGames } from './mistakes';
import { attempt, blunder, DAY, gameWithBlunder, START, tried } from './results.test-support';
import { standing } from './standing';

/** What comes again on this day, in this order: the ids of the puzzles and of the games. */
const due = (results: Recorded[], days: number, fromGames?: FromGames) =>
  dueNow(mistakes(results, fromGames), START + days * DAY).map((mistake) =>
    'puzzle' in mistake ? mistake.puzzle.id : mistake.blunder.game,
  );

const occasions: Occasion[] = [
  { kind: 'test', round: 'a' },
  { kind: 'mixed', round: 'a' },
  { kind: 'exercise', round: 'a', exercise: 'punish' },
  { kind: 'exercise', round: 'a', exercise: 'mistakes' },
];
const free: Occasion = { kind: 'free' };

test.each(occasions)(
  'what was missed comes again after three days: $kind $exercise',
  (occasion) => {
    const missed = attempt('a', false, 0, { occasion });
    expect(mistakes([missed])).toHaveLength(1);
    expect(due([missed], 2.999)).toEqual([]);
    expect(due([missed], 3)).toEqual(['a']);
    expect(due([missed], 300), 'until it is solved').toEqual(['a']);
  },
);

test.each([...occasions, free])('once it is solved, it is gone: $kind $exercise', (occasion) => {
  const results = [
    attempt('a', false, 0),
    attempt('b', false, 0),
    attempt('a', true, 1, { occasion }),
  ];
  expect(mistakes(results)).toHaveLength(1);
  expect(due(results, 10)).toEqual(['b']);
});

test('free solving has puzzles for everybody, so what was missed there does not come again', () => {
  expect(mistakes([attempt('a', false, 0, { occasion: free })])).toEqual([]);
  // Whatever is on the list already stays there, and does not have to wait any longer.
  const results = [attempt('a', false, 0), attempt('a', false, 2, { occasion: free })];
  expect(due(results, 3)).toEqual(['a']);
});

test('what was solved right away never comes again', () => {
  expect(mistakes([attempt('a', true, 0)])).toEqual([]);
});

test('what was missed once more waits for another three days', () => {
  const results = [attempt('a', false, 0), attempt('a', false, 3)];
  expect(mistakes(results), 'only once').toHaveLength(1);
  expect(due(results, 5.999)).toEqual([]);
  expect(due(results, 6)).toEqual(['a']);
});

test('the easiest comes first, whenever it was missed', () => {
  const results = [
    attempt('hard', false, 0, { rating: 1900 }),
    attempt('easy', false, 1, { rating: 900 }),
    attempt('middle', false, 0, { rating: 1400 }),
  ];
  expect(due(results, 9)).toEqual(['easy', 'middle', 'hard']);
});

test('the list keeps the 50 latest mistakes, and what drops out does not come back', () => {
  const missed = Array.from({ length: 50 }, (_, i) => attempt(`${i}`, false, i / 100));
  expect(due(missed, 9)).toHaveLength(50);

  const oneMore = [...missed, attempt('one more', false, 1)];
  expect(due(oneMore, 9)).toHaveLength(50);
  expect(due(oneMore, 9)).toContain('one more');
  expect(due(oneMore, 9)).not.toContain('0');

  const solved = [...oneMore, attempt('one more', true, 4)];
  expect(due(solved, 9)).toHaveLength(49);
  expect(due(solved, 9)).not.toContain('0');
});

test('whoever misses the oldest one again keeps it', () => {
  const missed = Array.from({ length: 50 }, (_, i) => attempt(`${i}`, false, i / 100));
  const results = [...missed, attempt('0', false, 1), attempt('one more', false, 2)];
  expect(due(results, 9)).toContain('0');
  expect(due(results, 9)).not.toContain('1');
});

describe('blunders from games', () => {
  const one = blunder('one', 0);

  test('come again three days after the move, until they are solved', () => {
    const missed = { blunders: [one], attempts: [] };
    expect(due([], 2.999, missed)).toEqual([]);
    expect(due([], 3, missed)).toEqual(['one']);
    expect(due([], 300, missed)).toEqual(['one']);
    expect(due([], 300, { blunders: [one], attempts: [tried(one, true, 3)] })).toEqual([]);
  });

  test('that were missed once more wait for another three days', () => {
    const missed = { blunders: [one], attempts: [tried(one, false, 3)] };
    expect(due([], 5.999, missed)).toEqual([]);
    expect(due([], 6, missed)).toEqual(['one']);
    const solved = [...missed.attempts, tried(one, true, 6)];
    expect(due([], 300, { blunders: [one], attempts: solved })).toEqual([]);
  });

  test('are there only once for each position, and the latest game counts', () => {
    const again = blunder('again', 1);
    const elsewhere = blunder('elsewhere', 1, 1);
    const all = { blunders: [one, again, elsewhere], attempts: [] };
    expect(due([], 3, all), 'since the latest one').toEqual([]);
    expect(due([], 9, all)).toEqual(['again', 'elsewhere']);
    // Whoever solves it is done with all of them.
    expect(due([], 9, { ...all, attempts: [tried(one, true, 4)] })).toEqual(['elsewhere']);
    // But then they do it once more.
    const relapse = { blunders: [one, again], attempts: [tried(one, true, 0.5)] };
    expect(due([], 9, relapse)).toEqual(['again']);
  });

  test('are the same later in a game, whatever the number of the move', () => {
    const { position, ...attempt } = tried(one, true, 4);
    expect(position).toMatch(/ 0 2$/);
    const later = { ...attempt, position: position.replace(/ 0 2$/, ' 4 20') };
    expect(due([], 9, { blunders: [one], attempts: [later] })).toEqual([]);
  });

  test('come before the puzzles, and first the one that waits for longest', () => {
    const results = [
      attempt('hard', false, 0, { rating: 1900 }),
      attempt('easy', false, 1, { rating: 900 }),
    ];
    const [first, second, third] = [0, 1, 2].map((i) => blunder(`${i}`, i, i));
    const all = { blunders: [first!, second!, third!], attempts: [tried(first!, false, 5)] };
    expect(due(results, 9, all)).toEqual(['1', '2', '0', 'easy', 'hard']);
  });

  test('share the 50 places with the puzzles', () => {
    const puzzles = Array.from({ length: 30 }, (_, i) => attempt(`puzzle ${i}`, false, i));
    const blunders = Array.from({ length: 21 }, (_, i) => blunder(`game ${i}`, i + 0.5, i));
    const all = due(puzzles, 99, { blunders, attempts: [] });
    expect(all).toHaveLength(50);
    expect(all, 'the oldest one is gone').not.toContain('puzzle 0');
    expect(all).toContain('game 0');
    // It does not come back when there is room again, and one that was missed again stays.
    const attempts = [tried(blunders[1]!, true, 40), tried(blunders[0]!, false, 50)];
    const more = [...puzzles, attempt('one more', false, 60), attempt('the next', false, 61)];
    const later = due(more, 99, { blunders, attempts });
    expect(later).toHaveLength(50);
    expect(later).not.toContain('puzzle 0');
    expect(later).not.toContain('puzzle 1');
    expect(later).toContain('game 0');
  });

  test('that nobody knows any more take no place', () => {
    expect(due([], 9, { blunders: [], attempts: [tried(one, false, 3)] })).toEqual([]);
  });
});

describe('looking through the games', () => {
  /** The games of a player, read in on another device. */
  async function gamesWith(name: string, ...games: RecordedEntry[][]): Promise<Games> {
    const storage = new BrowserStorage(name);
    const kept = games.flat().map((entry): KeptEntry => ({ ...entry, device: 'another' }));
    await new Games(storage).add([kept]);
    return new Games(storage);
  }

  test('finds the blunders of all of them and the attempts, in the order in which they happened', async () => {
    const [one, two] = [blunder('one', 0), blunder('two', 1, 1)];
    const games = await gamesWith(
      'two games',
      gameWithBlunder('two', 1, 1),
      gameWithBlunder('one', 0),
    );
    await games.entriesOfEach(['one', 'two']);
    const { kind, position, round, solved, duration } = tried(one, false, 3);
    await games.record('one', [{ kind, position, round, solved, duration }], START + 3 * DAY);
    const found = await lookThrough(games);
    expect(found.blunders.map(({ game, time }) => [game, time])).toEqual([
      ['one', one.time],
      ['two', two.time],
    ]);
    expect(found.attempts).toMatchObject([{ game: 'one', solved: false }]);
    expect(due([], 4, found)).toEqual(['two']);
    expect(due([], 6, found)).toEqual(['two', 'one']);
  });

  test('takes the latest 100, and an older one only as long as its blunder is not solved', async () => {
    const older = ['missed', 'solved', 'forgotten'].map((id, i) => gameWithBlunder(id, i, i));
    const latest = Array.from({ length: 100 }, (_, i) => gameWithBlunder(`${i}`, 10 + i, 10 + i));
    const games = await gamesWith('many games', ...older, ...latest);
    const attempts = [
      tried(blunder('missed', 0, 0), true, 3),
      tried(blunder('solved', 1, 1), false, 4),
      tried(blunder('missed', 0, 0), false, 5),
      tried(blunder('solved', 1, 1), true, 6),
    ];
    const asked: string[][] = [];
    const found = await lookThrough({
      list: () => games.list(),
      attempts: async () => attempts,
      entriesOfEach: (ids) => (asked.push([...ids]), games.entriesOfEach(ids)),
    });
    expect(found.blunders).toHaveLength(101);
    expect(found.blunders.map(({ game }) => game)).toEqual([
      'missed',
      ...latest.map((_, i) => `${i}`),
    ]);
    expect(asked.flat(), 'the others are not even read').toHaveLength(101);
  });

  test('never reads more than another 50, however many blunders were missed again', async () => {
    const attempts = Array.from({ length: 60 }, (_, i) =>
      tried(blunder(`${i}`, i, i), false, 60 + i),
    );
    const asked: string[] = [];
    await lookThrough({
      list: async () => [],
      attempts: async () => attempts,
      entriesOfEach: async (ids) => (asked.push(...ids), []),
    });
    expect(asked.toSorted()).toEqual(
      attempts
        .slice(10)
        .map(({ game }) => game)
        .toSorted(),
    );
  });

  test('passes over a game whose beginning only a newer version can read', async () => {
    const [beginning, ...rest] = gameWithBlunder('newer', 0);
    const newer = { ...beginning!, version: 99 as 1 };
    const games = await gamesWith('a newer game', [newer, ...rest], gameWithBlunder('one', 0, 1));
    const known = await lookThrough({
      list: () => games.list(),
      attempts: async () => [tried(blunder('newer', 0), false, 3)],
      entriesOfEach: (ids) => games.entriesOfEach(ids),
    });
    expect(known.blunders.map(({ game }) => game)).toEqual(['one']);
  });
});

test('whatever a player does at their blunders, rating, standing and profile stay as they are', async () => {
  const dialogs = { choose: async () => undefined, save: async () => {} };
  const progress = new Progress(new BrowserStorage('no result'), dialogs);
  for (const [i, solved] of [true, false, true, true].entries()) {
    const occasion = occasions[i]!;
    const { version, id, time, ...result } = attempt(`${i}`, solved, i, { occasion });
    await progress.record(result, time);
  }
  const game = gameWithBlunder('one', 0);
  await progress.games.add([game.map((entry): KeptEntry => ({ ...entry, device: 'another' }))]);
  const numbers = async () => {
    const results = await progress.resultsKeptOrNot();
    const profile = assess(results);
    const standings = exercises.map(({ key }) => standing(key, results));
    return { profile, bars: barsOf(profile), trail: trailOf(results), standings };
  };
  const before = await numbers();
  expect(before.profile.overall.count).toBeGreaterThan(0);
  expect(before.standings.some(({ tried }) => tried > 0)).toBe(true);

  await progress.games.entriesOf('one');
  for (const [i, solved] of [false, true].entries()) {
    const { kind, position, round, duration } = tried(blunder('one', 0), solved, 3 * (i + 1));
    const made = { kind, position, round, solved, duration };
    await progress.games.record('one', [made], START + 3 * (i + 1) * DAY);
  }
  expect((await lookThrough(progress.games)).attempts).toHaveLength(2);
  expect(await numbers()).toEqual(before);
});
