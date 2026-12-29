import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import type { KeptEntry } from '../game/entry';
import { PastBlunders, type FromGames } from '../game/past-blunders';
import { barsOf } from '../profile/bars';
import { BrowserStorage } from '../progress/browser-storage';
import { Progress, type Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';
import { assess, trailOf } from '../rating/rating';
import { exercises } from './exercises';
import { dueNow, mistakes } from './mistakes';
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

test('at most 50 are due at once, the latest ones, and the others follow when some are solved', () => {
  const missed = Array.from({ length: 50 }, (_, i) => attempt(`${i}`, false, i / 100));
  expect(due(missed, 9)).toHaveLength(50);

  const oneMore = [...missed, attempt('one more', false, 1)];
  expect(due(oneMore, 9)).toHaveLength(50);
  expect(due(oneMore, 9)).toContain('one more');
  expect(due(oneMore, 9)).not.toContain('0');

  const solved = [...oneMore, attempt('one more', true, 4)];
  expect(due(solved, 9)).toHaveLength(50);
  expect(due(solved, 9)).toContain('0');
});

test('whoever misses 20 every day still sees each of them again after three days', () => {
  const missed = Array.from({ length: 200 }, (_, i) => attempt(`${i}`, false, i / 20));
  const ids = missed.map(({ puzzle }) => puzzle.id);
  // By then there are 80, and only those from the first day are due.
  expect(due(missed.slice(0, 80), 3.99)).toEqual(ids.slice(0, 20));
  expect(due(missed.slice(0, 100), 4.99)).toEqual(ids.slice(0, 40));
  expect(due(missed, 9.99), 'the latest 50 of 140').toEqual(ids.slice(90, 140));
});

test('whoever misses the oldest one again keeps it', () => {
  const missed = Array.from({ length: 50 }, (_, i) => attempt(`${i}`, false, i / 100));
  const results = [...missed, attempt('0', false, 1), attempt('one more', false, 2)];
  expect(due(results, 9)).toContain('0');
  expect(due(results, 9)).not.toContain('1');
});

test('a puzzle that was missed while the clock was ahead does not come again and again', () => {
  // Whatever the player does now seems to come before that.
  const results = [attempt('a', true, 5), attempt('a', false, 365)];
  expect(due(results, 6)).toEqual([]);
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
    expect(all, 'the oldest one has to wait').not.toContain('puzzle 0');
    expect(all).toContain('game 0');
    // It has its turn when there is room again.
    const solved = { blunders, attempts: [tried(blunders[1]!, true, 40)] };
    expect(due(puzzles, 99, solved)).toHaveLength(50);
    expect(due(puzzles, 99, solved)).toContain('puzzle 0');
    // One that was missed again is no longer the oldest.
    const attempts = [...solved.attempts, tried(blunders[0]!, false, 50)];
    const more = [...puzzles, attempt('one more', false, 60), attempt('the next', false, 61)];
    const later = due(more, 99, { blunders, attempts });
    expect(later).toHaveLength(50);
    expect(later).not.toContain('puzzle 0');
    expect(later).not.toContain('puzzle 1');
    expect(later).toContain('game 0');
  });

  test('are due if they lie far ahead, because the clock must have been wrong', () => {
    const ahead = blunder('ahead', 365);
    const all = { blunders: [ahead], attempts: [] };
    expect(due([], 0, all)).toEqual(['ahead']);
    expect(due([], 361.999, all), 'until then').toEqual(['ahead']);
    // What was wrong by less than that only waits a little longer.
    expect(due([], 0, { blunders: [blunder('tomorrow', 1)], attempts: [] })).toEqual([]);
    // An attempt always comes after the blunder, even if the clock is right again.
    const attempts = [tried(ahead, false, 365.001)];
    expect(due([], 4, { blunders: [ahead], attempts })).toEqual(['ahead']);
    attempts.push(tried(ahead, true, 365.002));
    expect(due([], 4, { blunders: [ahead], attempts })).toEqual([]);
  });

  test('that nobody knows any more take no place', () => {
    expect(due([], 9, { blunders: [], attempts: [tried(one, false, 3)] })).toEqual([]);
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
  expect((await new PastBlunders(progress.games).look()).attempts).toHaveLength(2);
  expect(await numbers()).toEqual(before);
});
