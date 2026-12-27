import { expect, test } from 'vitest';
import { puzzles } from '../../content/packs.test-support';
import type { Puzzle } from '../exercise/puzzle';
import type { Supply } from '../exercise/supply';
import { supplyOf } from '../exercise/supply.test-support';
import type { Area, NewResult } from '../progress/result';
import { assess } from '../rating/rating';
import { randomNumbers, solves } from '../rating/simulated-player';
import {
  fullSupply,
  ids,
  play,
  playBefore,
  resultOf,
  share,
  strength,
  upTo,
} from './play.test-support';
import { following, mixedRound, strategyMisfit, suitable, untried } from './round';

/** Those of the puzzles that measure. */
const measuring = supplyOf(puzzles.filter(({ area }) => area !== 'strategy'));

const count = (results: NewResult[], ...areas: Area[]) =>
  results.filter(({ puzzle }) => areas.includes(puzzle.area)).length;

test.each([
  ['below 1200', 1150, 0],
  ['from 1200 on', 1250, 2],
  ['up to 1800', 1750, 2],
  ['above 1800', 1850, 0],
])('what a mixed round is made of: %s', async (_, rating, strategy) => {
  const before = strength(rating);
  expect(Math.abs(assess(before).overall.rating - rating)).toBeLessThan(10);
  for (let i = 0; i < 20; i++) {
    const round = await play(mixedRound(`${i}`), upTo(rating), before);
    expect(round).toHaveLength(10);
    expect(new Set(ids(round)).size, 'no puzzle comes twice').toBe(10);
    expect(count(round, 'strategy')).toBe(strategy);
    const others = (['tactics', 'calculation', 'endgame'] as const).map((area) =>
      count(round, area),
    );
    expect(others.sort()).toEqual(strategy ? [2, 3, 3] : [3, 3, 4]);
  }
});

test.each([
  ['below 1200', 1190, true, 0],
  ['from 1200 on', 1210, false, 2],
  ['up to 1800', 1790, true, 2],
  ['above 1800', 1810, false, 0],
])(
  'what happens in a round does not change what it is made of: %s',
  async (_, rating, solved, strategy) => {
    const before = strength(rating);
    for (let i = 0; i < 20; i++) {
      const round = await play(mixedRound(`${i}`), () => solved, before);
      expect(count(round, 'strategy')).toBe(strategy);
    }
  },
);

// The profile shows 1200 for 1199.6, and may not say then that strategy starts at 1200.
test.each([
  [1199.4, 'hard'],
  [1199.6, undefined],
  [1800.4, undefined],
  [1800.6, 'easy'],
])('strategy starts and ends with the rating that the player gets to see: %d', (rating, misfit) => {
  expect(strategyMisfit(rating)).toBe(misfit);
});

const areas = (results: NewResult[]) => results.map(({ puzzle }) => puzzle.area);

test('tactics, calculation and endgame take turns, also from one round to the next', async () => {
  const first = await play(mixedRound('first'), upTo(1500));
  const second = await play(mixedRound('second'), upTo(1500), first);
  const turns = areas([...first, ...second]).filter((area) => area !== 'strategy');
  expect(turns).toEqual(
    turns.map((_, i) => (['tactics', 'calculation', 'endgame'] as const)[i % 3]),
  );
});

test.each([
  ['the first three puzzles of the round', 3, 'first'],
  ['the whole round before', 10, 'second'],
])('they still take turns if the clock was ahead for %s', async (_, ahead, id) => {
  const last = (await play(mixedRound('first'), upTo(1500))).slice(0, ahead);
  const turns = areas([...last, ...(await playBefore(last, mixedRound(id)))]).filter(
    (area) => area !== 'strategy',
  );
  expect(turns).toEqual(
    turns.map((_, i) => (['tactics', 'calculation', 'endgame'] as const)[i % 3]),
  );
});

test('practice in between does not disturb the turns', async () => {
  const first = await play(mixedRound('first'), upTo(1150), strength(1150));
  const practice = first.map(({ puzzle, solved, duration }): NewResult => ({
    kind: 'exercise',
    round: 'an exercise',
    exercise: 'pawns',
    puzzle: { ...puzzle, area: 'endgame', id: `exercise ${puzzle.id}` },
    solved,
    duration,
  }));
  const results = [...strength(1150), ...first, ...practice];
  // Four of the ten were on tactics, the first one and the last one.
  const second = await play(mixedRound('second'), upTo(1150), results);
  expect(areas(second).slice(0, 3)).toEqual(['calculation', 'endgame', 'tactics']);
});

test('puzzles on strategy come at any place', async () => {
  const rounds = await Promise.all(
    Array.from({ length: 200 }, (_, i) => play(mixedRound(`${i}`), upTo(1500))),
  );
  const places = rounds.flatMap((round) =>
    areas(round).flatMap((area, place) => (area === 'strategy' ? [place] : [])),
  );
  for (let place = 0; place < 10; place++) {
    // 40 of 200, if chance is fair
    const often = places.filter((other) => other === place).length;
    expect(often, `place ${place}`).toBeGreaterThan(20);
    expect(often, `place ${place}`).toBeLessThan(60);
  }
});

test('the same round leads to the same puzzles, another one to others', async () => {
  const round = async (id: string) => ids(await play(mixedRound(id), upTo(1500)));
  expect(await round('a')).toEqual(await round('a'));
  const first = await Promise.all(
    Array.from({ length: 50 }, (_, i) => mixedRound(`${i}`).next([], fullSupply)),
  );
  expect(new Set(first).size, 'not always the same one to begin with').toBeGreaterThan(5);
});

test('a round that was interrupted goes on with the same puzzle', async () => {
  const before = strength(1500);
  const round = await play(mixedRound('a'), upTo(1500), before);
  for (let done = 0; done < 10; done++) {
    // As if the app had started again, without any pack
    const results = [...before, ...round.slice(0, done)];
    const next = await mixedRound('a').next(results, supplyOf(puzzles));
    expect(next?.id).toBe(round[done]!.puzzle.id);
  }
});

/** Plays rounds one after the other as a player with these strengths would, by chance. */
async function playAsPlayer(
  strengths: Record<string, number>,
  rounds: number,
  seed: number,
  supply = measuring,
) {
  const random = randomNumbers(seed);
  const solved = (puzzle: Puzzle) =>
    solves(strengths[puzzle.area] ?? strengths.all!, puzzle, random);
  let results: NewResult[] = [];
  for (let i = 0; i < rounds; i++) {
    results = [...results, ...(await play(mixedRound(`${seed} ${i}`), solved, results, supply))];
  }
  return results;
}

/** Several players of the same strengths. Each has luck of their own. */
const players = (count: number, ...[strengths, rounds, supply]: SamePlayers) =>
  Promise.all(
    Array.from({ length: count }, (_, seed) => playAsPlayer(strengths, rounds, seed, supply)),
  );
type SamePlayers = [strengths: Record<string, number>, rounds: number, supply?: Supply];

test.each([1000, 1500, 2000])('a player of %i solves about 6 out of 10', async (all) => {
  // Not those of the first two rounds, which have to find out how strong the player is.
  const solved = share((await players(15, { all }, 12)).flatMap((results) => results.slice(20)));
  expect(solved).toBeGreaterThan(0.55);
  expect(solved).toBeLessThan(0.65);
});

test.each([800, 1000, 1200, 1500, 2000])(
  'after 50 rounds, there still are enough puzzles that suit a player of %i',
  async (all) => {
    const results = await players(6, { all }, 75, fullSupply);
    const late = results.flatMap((results) => results.slice(500));
    expect(late).toHaveLength(6 * 250);
    expect(share(late)).toBeGreaterThan(0.5);
    expect(share(late)).toBeLessThan(0.7);
  },
  // It takes one or two seconds, but the computer may be busy with something else.
  30_000,
);

test('puzzles get easier in an area where the player is weaker', async () => {
  const results = await players(10, { all: 1600, endgame: 1200 }, 20);
  const late = results.flatMap((results) => results.slice(100));
  const mean = (area: Area) => {
    const ratings = late.flatMap(({ puzzle }) => (puzzle.area === area ? [puzzle.rating] : []));
    return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
  };
  expect(mean('tactics') - mean('endgame')).toBeGreaterThan(250);
  expect(share(late.filter(({ puzzle }) => puzzle.area === 'endgame'))).toBeGreaterThan(0.5);
});

test('any round can choose puzzles that players of a strength solve in 6 of 10 cases', async () => {
  const wish = { areas: { tactics: 0 }, fits: () => true };
  const chosen = await Promise.all(
    Array.from({ length: 100 }, (_, i) =>
      fullSupply.closest({ ...wish, ...suitable(1600, `${i}`) }),
    ),
  );
  // A puzzle that is 70 points easier gives a chance of 1 / (1 + 10 ** (-70 / 400)) = 0.6.
  for (const puzzle of chosen) expect(Math.abs(puzzle!.rating - 1530)).toBeLessThan(60);
  expect(new Set(chosen).size, 'not the same one in every round').toBeGreaterThan(10);
  // 1 / (1 + 10 ** (147 / 400)) = 0.3
  expect(suitable(1600, 'a', 0.3).rating).toBeCloseTo(1747, 0);
});

test('any round can leave out the puzzles that were tried before', () => {
  const [first, second, third] = puzzles as [Puzzle, Puzzle, Puzzle];
  const results = [resultOf(mixedRound('a'), first, true), resultOf(mixedRound('b'), third, false)];
  expect([first, second, third].filter(untried(results))).toEqual([second]);
});

/** The first puzzles of these areas, this many of each. */
const some = (count: number, ...from: Area[]) =>
  supplyOf(
    from.flatMap((area) => puzzles.filter((puzzle) => puzzle.area === area).slice(0, count)),
  );

// It takes a few seconds, but the computer may be busy with something else.
test('no puzzle comes twice as long as there are new ones, whatever they were given for', async () => {
  // Every second puzzle
  const practice = puzzles
    .filter((_, i) => i % 2 === 0)
    .map(({ id, rating, deviation, area }, i): NewResult => ({
      ...(i % 2 ? { kind: 'free' } : { kind: 'exercise', round: 'x', exercise: 'fork' }),
      puzzle: { id, rating, deviation, area },
      solved: true,
      duration: 5000,
    }));
  let results = practice;
  for (let i = 0; i < 20; i++) {
    results = [...results, ...(await play(mixedRound(`${i}`), upTo(1500), results))];
  }
  expect(results).toHaveLength(practice.length + 200);
  expect(new Set(ids(results)).size).toBe(results.length);
}, 30_000);

test('an area without new puzzles leaves its turn to the others', async () => {
  const tactics = puzzles.filter(({ area }) => area === 'tactics').slice(0, 1);
  const others = puzzles.filter(({ area }) => area === 'calculation' || area === 'endgame');
  const round = await play(mixedRound('a'), upTo(1500), [], supplyOf([...tactics, ...others]));
  expect(areas(round)).toEqual([
    'tactics',
    ...Array.from({ length: 4 }, () => ['calculation', 'endgame']).flat(),
    'calculation',
  ]);
});

test('once all puzzles were tried, they come again, but not in the same round', async () => {
  const supply = some(5, 'tactics', 'calculation', 'endgame', 'strategy');
  const first = await play(mixedRound('first'), upTo(1500), [], supply);
  const second = await play(mixedRound('second'), upTo(1500), first, supply);
  const third = await play(mixedRound('third'), upTo(1500), [...first, ...second], supply);
  // 15 to measure and 5 on strategy, so the second round has the last 7 and the first repeats.
  expect(new Set(ids([...first, ...second])).size).toBe(19);
  for (const round of [first, second, third]) {
    expect(round).toHaveLength(10);
    expect(new Set(ids(round)).size).toBe(10);
    expect(count(round, 'strategy')).toBe(round === third ? 1 : 2);
  }
});

const none = supplyOf([]);

test('without enough puzzles, the round is over sooner', async () => {
  const round = await play(mixedRound('a'), upTo(1500), [], some(2, 'tactics', 'endgame'));
  expect(round).toHaveLength(4);
  expect(await mixedRound('a').next([], none)).toBeUndefined();
});

test('a round that is over stays over after a restart', async () => {
  const before = strength(1500);
  for (const supply of [fullSupply, some(1, 'tactics')]) {
    const results = [...before, ...(await play(mixedRound('a'), upTo(1500), before, supply))];
    expect(await following(mixedRound('a'), results, supply)).toBeUndefined();
    expect(await following(mixedRound('a'), results, none)).toBeUndefined();
  }
});

test('without a single puzzle there is no round that could be over', async () => {
  for (const before of [[], strength(1500)]) {
    await expect(following(mixedRound('a'), before, none)).rejects.toThrow('no puzzles');
  }
});
