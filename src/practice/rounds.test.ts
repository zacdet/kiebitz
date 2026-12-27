import { describe, expect, test } from 'vitest';
import { puzzles } from '../../content/packs.test-support';
import type { Puzzle } from '../exercise/puzzle';
import { supplyOf } from '../exercise/supply.test-support';
import type { NewResult } from '../progress/result';
import { assess } from '../rating/rating';
import { randomNumbers, solves } from '../rating/simulated-player';
import { ids, play, share, stock, strength, upTo } from '../session/play.test-support';
import { mixedRound } from '../session/round';
import { belongsTo, exercises, type Exercise } from './exercises';
import { exerciseRound, mistakesRound } from './rounds';

const byId = new Map(puzzles.map((puzzle) => [puzzle.id, puzzle]));
const exercise = (key: string) => exercises.find((exercise) => exercise.key === key)!;

test.each(exercises)(
  'a round of $key: ten different puzzles that belong to it',
  async (exercise) => {
    const round = await play(exerciseRound(exercise, 'a'), upTo(1500), strength(1500));
    expect(round).toHaveLength(10);
    expect(new Set(ids(round)).size).toBe(10);
    for (const { puzzle, ...result } of round) {
      expect(belongsTo(exercise, byId.get(puzzle.id)!), puzzle.id).toBe(true);
      expect(result).toMatchObject({ kind: 'exercise', round: 'a', exercise: exercise.key });
    }
  },
);

test('goes on with the same puzzle after an interruption, and another round has others', async () => {
  const round = (id: string) => exerciseRound(exercise('pinAndSkewer'), id);
  const played = await play(round('a'), upTo(1500));
  for (let done = 0; done < 10; done++) {
    const next = await round('a').next(played.slice(0, done), supplyOf(puzzles));
    expect(next?.id).toBe(played[done]!.puzzle.id);
  }
  expect(ids(await play(round('b'), upTo(1500)))).not.toEqual(ids(played));
});

test('new puzzles come first, and only then those that were tried before', async () => {
  const mine = puzzles.filter((puzzle) => belongsTo(exercise('queenEndgames'), puzzle));
  const supply = supplyOf(mine.slice(0, 12));
  const round = (id: string) => exerciseRound(exercise('queenEndgames'), id);
  const first = await play(round('a'), upTo(1500), [], supply);
  const second = await play(round('b'), upTo(1500), first, supply);
  expect(new Set(ids([...first, ...second.slice(0, 2)])).size).toBe(12);
  expect(new Set(ids(second)).size).toBe(10);
});

/** The results of a player with this strength, by chance. */
async function practise(exercise: Exercise, rounds: number, strength: number, before: NewResult[]) {
  const all: NewResult[] = [];
  for (let seed = 0; seed < 12; seed++) {
    const random = randomNumbers(seed);
    const solved = (puzzle: Puzzle) => solves(strength, puzzle, random);
    let results: NewResult[] = [...before];
    for (let i = 0; i < rounds; i++) {
      const round = await play(exerciseRound(exercise, `${seed} ${i}`), solved, results);
      results = [...results, ...round];
    }
    all.push(...results.slice(before.length));
  }
  return all;
}

describe.each([800, 1200, 1600, 2000])('a player of %i', (rating) => {
  test.each(['doubleAttack', 'longLines', 'rookEndgames', 'openingTactics'])(
    'solves about 6 out of 10 in %s, even if nothing was known before',
    async (key) => {
      const results = await practise(exercise(key), 3, rating, []);
      // The first round has to find out how strong the player is.
      const solved = share(results.filter((_, i) => i % 30 >= 10));
      expect(solved).toBeGreaterThan(0.5);
      expect(solved).toBeLessThan(0.7);
    },
  );

  test('solves about 3 out of 10 without a hint', async () => {
    const solved = share(await practise(exercise('noHint'), 2, rating, strength(rating)));
    expect(solved).toBeGreaterThan(0.2);
    expect(solved).toBeLessThan(0.4);
  });
});

test('an exercise gets easier for players who are worse at it than at the rest', async () => {
  const results = await practise(exercise('pawnEndgames'), 6, 1200, strength(1700));
  // Their first round, and the last two of six
  expect(share(results.filter((_, i) => i % 60 < 10))).toBeLessThan(0.4);
  expect(share(results.filter((_, i) => i % 60 >= 40))).toBeGreaterThan(0.5);
});

test('strategy has a scale of its own, so there the rating makes no difference', async () => {
  const round = (before: NewResult[]) =>
    play(exerciseRound(exercise('space'), 'a'), upTo(1500), before);
  expect(ids(await round(strength(2000)))).toEqual(ids(await round([])));
});

test('practice changes no rating, whatever comes of it', async () => {
  const mixed = await play(mixedRound('before'), upTo(1500), strength(1400));
  const before = [...strength(1400), ...mixed];
  const list = mixed.filter(({ solved }) => !solved).map(({ puzzle }) => puzzle);
  expect(list.length).toBeGreaterThan(0);
  for (const solved of [true, false]) {
    const rounds = [
      ...exercises.map((exercise) => exerciseRound(exercise, exercise.key)),
      mistakesRound(list, 'mistakes'),
    ];
    let results = before;
    for (const round of rounds) {
      results = [...results, ...(await play(round, () => solved, results))];
    }
    expect(results.length).toBe(before.length + 230 + list.length);
    expect(assess(results)).toEqual(assess(before));
  }
});

describe('a round of mistakes', () => {
  const some = puzzles.slice(0, 15);

  test('has the puzzles of the list in their order, ten at most', async () => {
    const round = await play(mistakesRound(some, 'a'), () => true);
    expect(ids(round)).toEqual(some.slice(0, 10).map(({ id }) => id));
    for (const result of round) {
      expect(result).toMatchObject({ kind: 'exercise', round: 'a', exercise: 'mistakes' });
    }
    expect(await play(mistakesRound(some.slice(0, 3), 'a'), () => false)).toHaveLength(3);
  });

  test('leaves out puzzles that the app does not know', async () => {
    const unknown = { ...some[1]!, id: 'from a newer version' };
    const list = [some[0]!, unknown, some[2]!];
    const round = await play(mistakesRound(list, 'a'), () => true);
    expect(ids(round)).toEqual([some[0]!.id, some[2]!.id]);
  });

  test('goes on where it was interrupted', async () => {
    const played = await play(mistakesRound(some, 'a'), () => false);
    const next = await mistakesRound(some, 'a').next(played.slice(0, 4), stock);
    expect(next?.id).toBe(some[4]!.id);
  });
});
