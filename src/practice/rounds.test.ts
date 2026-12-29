import { describe, expect, test } from 'vitest';
import { puzzles } from '../../content/packs.test-support';
import type { Puzzle } from '../exercise/puzzle';
import { Supply } from '../exercise/supply';
import { filesOf, supplyOf } from '../exercise/supply.test-support';
import type { FoundBlunder, PastBlunder } from '../game/blunders';
import type { Attempt } from '../game/entry';
import type { Area, NewResult } from '../progress/result';
import { assess } from '../rating/rating';
import { randomNumbers, solves } from '../rating/simulated-player';
import {
  fullSupply,
  ids,
  play,
  resultOf,
  share,
  strength,
  upTo,
} from '../session/play.test-support';
import { following, mixedRound, type Round, type Step } from '../session/round';
import { belongsTo, exercises, type Exercise } from './exercises';
import { blunder, tried } from './results.test-support';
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

test('puzzles from other areas only help out, unless the exercise is about all of them', async () => {
  const from = (area: Area, rating: number): Puzzle => ({
    ...puzzles[0]!,
    id: `${area} ${rating}`,
    area,
    rating,
    themes: ['fork', 'openingTags'],
  });
  const first = async (key: string, supply: Puzzle[]) =>
    (await exerciseRound(exercise(key), 'a').next([], supplyOf(supply)))?.id;
  // This is about the rating at which a new player solves 6 out of 10.
  const elsewhere = from('endgame', 1430);
  expect(await first('doubleAttack', [elsewhere, from('tactics', 1480)])).toBe('tactics 1480');
  expect(await first('doubleAttack', [elsewhere, from('tactics', 1600)])).toBe('endgame 1430');
  expect(await first('openingTactics', [elsewhere, from('tactics', 1480)])).toBe('endgame 1430');
  // And this about the one for 3 out of 10.
  const harder = from('endgame', 1650);
  expect(await first('noHint', [harder, from('calculation', 1700)])).toBe('endgame 1650');
});

test('an exercise on endgames never fetches a pack from another area', async () => {
  const far = { ...puzzles[0]!, area: 'endgame' as const, rating: 1900, themes: ['pawnEndgame'] };
  const load = () => Promise.reject(new Error('There are no endgames in here'));
  const supply = new Supply([...filesOf([far]), { area: 'tactics', from: 0, load }]);
  expect(await exerciseRound(exercise('pawnEndgames'), 'a').next([], supply)).toBe(far);
});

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
  const list = mixed.filter(({ solved }) => !solved).map(({ puzzle }) => ({ puzzle, time: 0 }));
  expect(list.length).toBeGreaterThan(0);
  for (const solved of [true, false]) {
    const rounds = [
      ...exercises.map((exercise) => exerciseRound(exercise, exercise.key)),
      (await mistakesRound(list, 'mistakes', fullSupply))!,
    ];
    let results = before;
    for (const round of rounds) {
      results = [...results, ...(await play(round, () => solved, results))];
    }
    expect(results.length).toBe(before.length + 10 * exercises.length + list.length);
    expect(assess(results)).toEqual(assess(before));
  }
});

describe('a round of mistakes', () => {
  const some = puzzles.slice(0, 15);
  const unknown = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ ...some[i]!, id: `from a newer version ${i}` }));
  const listOf = (due: readonly NewResult['puzzle'][], blunders: PastBlunder[]) => [
    ...blunders.map((blunder) => ({ blunder, time: 0 })),
    ...due.map((puzzle) => ({ puzzle, time: 0 })),
  ];
  /** The games in which all of these are still there. */
  const gamesWith = (blunders: PastBlunder[]) => ({
    recall: async (some: readonly FoundBlunder[]) =>
      some.map(({ game }) => blunders.find((one) => one.game === game)),
  });
  const round = (due: readonly NewResult['puzzle'][], ...blunders: PastBlunder[]) =>
    mistakesRound(listOf(due, blunders), 'a', fullSupply, gamesWith(blunders));

  test('has the puzzles of the list in their order, ten at most', async () => {
    const played = await play((await round(some))!, () => true);
    expect(ids(played)).toEqual(some.slice(0, 10).map(({ id }) => id));
    for (const result of played) {
      expect(result).toMatchObject({ kind: 'exercise', round: 'a', exercise: 'mistakes' });
    }
    expect(await play((await round(some.slice(0, 3)))!, () => false)).toHaveLength(3);
  });

  test('leaves out puzzles that the app does not know, and does not count them', async () => {
    const few = (await round([some[0]!, ...unknown(2), some[1]!]))!;
    expect(few.length).toBe(2);
    expect(ids(await play(few, () => true))).toEqual(some.slice(0, 2).map(({ id }) => id));
    // The next ones on the list take their places.
    const many = (await round([...unknown(9), ...some]))!;
    expect(many.length).toBe(10);
    expect(ids(await play(many, () => true))).toEqual(some.slice(0, 10).map(({ id }) => id));
  });

  test('there is none if the app does not know any of them', async () => {
    expect(await round(unknown(3))).toBeUndefined();
    expect(await round([])).toBeUndefined();
  });

  /** What comes up in a round, one after the other: the ids of the puzzles and of the games. */
  async function through(round: Round, supply = fullSupply): Promise<string[]> {
    const results: NewResult[] = [];
    const attempts: Attempt[] = [];
    const names: string[] = [];
    let step: Step | undefined;
    while ((step = await following(round, results, supply, attempts))) {
      expect(step.place).toBe(names.length + 1);
      if ('puzzle' in step) results.push(resultOf(round, step.puzzle, true));
      else attempts.push(tried(step.blunder, false, 9, 'a'));
      names.push('puzzle' in step ? step.puzzle.id : step.blunder.game);
    }
    expect(names).toHaveLength(round.length);
    return names;
  }

  test('begins with the blunders, and the puzzles have the places that are left', async () => {
    const [first, second] = [blunder('first', 0), blunder('second', 0, 1)];
    expect(await through((await round(some, first, second))!)).toEqual([
      'first',
      'second',
      ...some.slice(0, 8).map(({ id }) => id),
    ]);
    expect(await through((await round([], first))!)).toEqual(['first']);
  });

  describe('without the internet', () => {
    const load = () => Promise.reject(new Error('There is no internet'));
    const areas = new Set(some.map(({ area }) => area));
    const offline = new Supply([...areas].map((area) => ({ area, from: 0, load })));
    const blunders = Array.from({ length: 12 }, (_, i) => blunder(`${i}`, 0, i));

    test.each([12, 9, 1])('has up to ten blunders and no puzzle: %i', async (count) => {
      const all = blunders.slice(0, count);
      const list = listOf(some, all);
      const only = (await mistakesRound(list, 'a', offline, gamesWith(all)))!;
      expect(await through(only, offline)).toEqual(all.slice(0, 10).map(({ game }) => game));
    });

    test('says so if there are only puzzles', async () => {
      await expect(mistakesRound(listOf(some, []), 'a', offline)).rejects.toThrow('no internet');
    });
  });

  test('a blunder that is not in its game any more leaves its place to the next one', async () => {
    const blunders = Array.from({ length: 12 }, (_, i) => blunder(`${i}`, 0, i));
    const [, second, ...others] = blunders;
    const known = gamesWith([second!, ...others]);
    const ten = (await mistakesRound(listOf(some, blunders), 'a', fullSupply, known))!;
    expect(await through(ten)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    const left = async (known: PastBlunder[]) =>
      mistakesRound(listOf([], blunders), 'a', fullSupply, gamesWith(known));
    expect(await through((await left(blunders.slice(-2)))!)).toEqual(['10', '11']);
    expect(await left([])).toBeUndefined();
  });

  test('attempts from another round are none of this one', async () => {
    const mine = (await round(some.slice(0, 2), blunder('one', 0)))!;
    const before = [tried(blunder('one', 0), false, 3, 'another round')];
    expect(await following(mine, [], fullSupply, before)).toMatchObject({
      place: 1,
      blunder: { game: 'one' },
    });
  });

  test('goes on where it was interrupted', async () => {
    const played = await play((await round(some))!, () => false);
    const next = await (await round(some))!.next(played.slice(0, 4), fullSupply);
    expect(next?.id).toBe(some[4]!.id);
  });
});
