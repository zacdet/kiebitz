import { expect, test } from 'vitest';
import lichessPack from '../../content/puzzles/lichess.json?raw';
import strategyPack from '../../content/strategy/strategy.json?raw';
import { readPack, type Puzzle } from '../exercise/puzzle';
import type { Area, NewResult } from '../progress/result';
import { assess } from '../rating/rating';
import { randomNumbers, solves } from '../rating/simulated-player';
import { following, mixedRound, suitable, untried, type Round, type Step } from './round';

/** The puzzles that come with the app. */
const lichess = readPack(JSON.parse(lichessPack));
const stock = [...lichess, ...readPack(JSON.parse(strategyPack))];

/** A player who solves every puzzle up to this rating, and none above. */
const upTo =
  (rating: number) =>
  (puzzle: Puzzle): boolean =>
    puzzle.rating <= rating;

const resultOf = (round: Round, puzzle: Puzzle, solved: boolean): NewResult => ({
  ...round.occasion,
  puzzle: {
    id: puzzle.id,
    rating: puzzle.rating,
    deviation: puzzle.deviation,
    area: puzzle.area,
  },
  solved,
  duration: 5000,
});

/** Plays a round to its end. The results come after those that are there already. */
function play(
  round: Round,
  solved: (puzzle: Puzzle) => boolean,
  results: NewResult[] = [],
  puzzles = stock,
): NewResult[] {
  const all = [...results];
  let step: Step | undefined;
  while ((step = following(round, all, puzzles))) {
    all.push(resultOf(round, step.puzzle, solved(step.puzzle)));
  }
  return all.slice(results.length);
}

/** Results that lead to about this rating: one half of puzzles that are this hard was solved. */
const strength = (rating: number): NewResult[] =>
  Array.from({ length: 60 }, (_, i) => ({
    kind: 'test',
    round: 'the test',
    puzzle: {
      id: `test ${i}`,
      rating,
      deviation: 80,
      area: (['tactics', 'calculation', 'endgame'] as const)[i % 3]!,
    },
    solved: i % 2 === 0,
    duration: 5000,
  }));

const count = (results: NewResult[], ...areas: Area[]) =>
  results.filter(({ puzzle }) => areas.includes(puzzle.area)).length;

const ids = (results: NewResult[]) => results.map(({ puzzle }) => puzzle.id);

test.each([
  ['below 1200', 1150, 0],
  ['from 1200 on', 1250, 2],
  ['up to 1800', 1750, 2],
  ['above 1800', 1850, 0],
])('what a mixed round is made of: %s', (_, rating, strategy) => {
  const before = strength(rating);
  expect(Math.abs(assess(before).overall.rating - rating)).toBeLessThan(10);
  for (let i = 0; i < 20; i++) {
    const round = play(mixedRound(`${i}`), upTo(rating), before);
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
  (_, rating, solved, strategy) => {
    const before = strength(rating);
    for (let i = 0; i < 20; i++) {
      expect(
        count(
          play(mixedRound(`${i}`), () => solved, before),
          'strategy',
        ),
      ).toBe(strategy);
    }
  },
);

const areas = (results: NewResult[]) => results.map(({ puzzle }) => puzzle.area);

test('tactics, calculation and endgame take turns, also from one round to the next', () => {
  const first = play(mixedRound('first'), upTo(1500));
  const second = play(mixedRound('second'), upTo(1500), first);
  const turns = areas([...first, ...second]).filter((area) => area !== 'strategy');
  expect(turns).toEqual(
    turns.map((_, i) => (['tactics', 'calculation', 'endgame'] as const)[i % 3]),
  );
});

test('practice in between does not disturb the turns', () => {
  const first = play(mixedRound('first'), upTo(1150), strength(1150));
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
  expect(areas(play(mixedRound('second'), upTo(1150), results)).slice(0, 3)).toEqual([
    'calculation',
    'endgame',
    'tactics',
  ]);
});

test('puzzles on strategy come at any place', () => {
  // The puzzles do not matter for that, so a tenth of them will do.
  const puzzles = stock.filter((_, i) => i % 10 === 0);
  const places = Array.from({ length: 200 }, (_, i) =>
    areas(play(mixedRound(`${i}`), upTo(1500), [], puzzles)).flatMap((area, place) =>
      area === 'strategy' ? [place] : [],
    ),
  );
  for (let place = 0; place < 10; place++) {
    // 40 of 200, if chance is fair
    const often = places.flat().filter((other) => other === place).length;
    expect(often, `place ${place}`).toBeGreaterThan(20);
    expect(often, `place ${place}`).toBeLessThan(60);
  }
});

test('the same round leads to the same puzzles, another one to others', () => {
  const round = (id: string) => ids(play(mixedRound(id), upTo(1500)));
  expect(round('a')).toEqual(round('a'));
  const first = Array.from({ length: 50 }, (_, i) => mixedRound(`${i}`).next([], stock)!.id);
  expect(new Set(first).size, 'not always the same one to begin with').toBeGreaterThan(5);
});

test('a round that was interrupted goes on with the same puzzle', () => {
  const before = strength(1500);
  const round = play(mixedRound('a'), upTo(1500), before);
  for (let done = 0; done < 10; done++) {
    // As if the app had started again
    const next = mixedRound('a').next([...before, ...round.slice(0, done)], stock);
    expect(next?.id).toBe(round[done]!.puzzle.id);
  }
});

/** Plays rounds one after the other as a player with these strengths would, by chance. */
function playAsPlayer(strengths: Record<string, number>, rounds: number, seed: number) {
  const random = randomNumbers(seed);
  const solved = (puzzle: Puzzle) =>
    solves(strengths[puzzle.area] ?? strengths.all!, puzzle, random);
  let results: NewResult[] = [];
  for (let i = 0; i < rounds; i++) {
    results = [...results, ...play(mixedRound(`${seed} ${i}`), solved, results, lichess)];
  }
  return results;
}

const share = (results: NewResult[]) =>
  results.filter(({ solved }) => solved).length / results.length;

test.each([1000, 1500, 2000])('a player of %i solves about 6 out of 10', (all) => {
  const players = Array.from({ length: 15 }, (_, i) => playAsPlayer({ all }, 12, i));
  // Not those of the first two rounds, which have to find out how strong the player is.
  const solved = share(players.flatMap((results) => results.slice(20)));
  expect(solved).toBeGreaterThan(0.55);
  expect(solved).toBeLessThan(0.65);
});

test('puzzles get easier in an area where the player is weaker', () => {
  const players = Array.from({ length: 10 }, (_, i) =>
    playAsPlayer({ all: 1600, endgame: 1200 }, 20, i),
  );
  const late = players.flatMap((results) => results.slice(100));
  const mean = (area: Area) => {
    const ratings = late.flatMap(({ puzzle }) => (puzzle.area === area ? [puzzle.rating] : []));
    return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
  };
  expect(mean('tactics') - mean('endgame')).toBeGreaterThan(250);
  expect(share(late.filter(({ puzzle }) => puzzle.area === 'endgame'))).toBeGreaterThan(0.5);
});

test('any round can choose puzzles that players of a strength solve in 6 of 10 cases', () => {
  const chosen = Array.from({ length: 100 }, (_, i) => suitable(lichess, 1600, `${i}`)!);
  // A puzzle that is 70 points easier gives a chance of 1 / (1 + 10 ** (-70 / 400)) = 0.6.
  for (const { rating } of chosen) expect(Math.abs(rating - 1530)).toBeLessThan(60);
  expect(new Set(chosen).size, 'not the same one in every round').toBeGreaterThan(10);
  expect(suitable([], 1600, 'a')).toBeUndefined();
});

test('any round can leave out the puzzles that were tried before', () => {
  const [first, second, third] = lichess as [Puzzle, Puzzle, Puzzle];
  const results = [resultOf(mixedRound('a'), first, true), resultOf(mixedRound('b'), third, false)];
  expect(untried([first, second, third], results)).toEqual([second]);
});

/** The first puzzles of these areas, this many of each. */
const some = (count: number, ...from: Area[]) =>
  from.flatMap((area) => stock.filter((puzzle) => puzzle.area === area).slice(0, count));

test('no puzzle comes twice as long as there are new ones, whatever they were given for', () => {
  // Every fourth puzzle. The first few hundred would all be too easy to ever come for this player.
  const practised = stock.filter((_, i) => i % 4 === 0);
  const practice = practised.map(({ id, rating, deviation, area }, i): NewResult => ({
    ...(i % 2 ? { kind: 'free' } : { kind: 'exercise', round: 'x', exercise: 'fork' }),
    puzzle: { id, rating, deviation, area },
    solved: true,
    duration: 5000,
  }));
  let results = practice;
  for (let i = 0; i < 20; i++) {
    results = [...results, ...play(mixedRound(`${i}`), upTo(1500), results)];
  }
  expect(results).toHaveLength(practice.length + 200);
  expect(new Set(ids(results)).size).toBe(results.length);
});

test('an area without new puzzles leaves its turn to the others', () => {
  const puzzles = [...some(1, 'tactics'), ...some(10, 'calculation', 'endgame')];
  const round = play(mixedRound('a'), upTo(1500), [], puzzles);
  expect(areas(round)).toEqual([
    'tactics',
    ...Array.from({ length: 4 }, () => ['calculation', 'endgame']).flat(),
    'calculation',
  ]);
});

test('once all puzzles were tried, they come again, but not in the same round', () => {
  const puzzles = some(5, 'tactics', 'calculation', 'endgame', 'strategy');
  const first = play(mixedRound('first'), upTo(1500), [], puzzles);
  const second = play(mixedRound('second'), upTo(1500), first, puzzles);
  const third = play(mixedRound('third'), upTo(1500), [...first, ...second], puzzles);
  // 15 to measure and 5 on strategy, so the second round has the last 7 and the first repeats.
  expect(new Set(ids([...first, ...second])).size).toBe(19);
  for (const round of [first, second, third]) {
    expect(round).toHaveLength(10);
    expect(new Set(ids(round)).size).toBe(10);
    expect(count(round, 'strategy')).toBe(round === third ? 1 : 2);
  }
});

test('without enough puzzles, the round is over sooner', () => {
  expect(play(mixedRound('a'), upTo(1500), [], some(2, 'tactics', 'endgame'))).toHaveLength(4);
  expect(mixedRound('a').next([], [])).toBeUndefined();
});

test('a round that is over stays over after a restart', () => {
  const before = strength(1500);
  for (const puzzles of [stock, some(1, 'tactics')]) {
    const results = [...before, ...play(mixedRound('a'), upTo(1500), before, puzzles)];
    expect(following(mixedRound('a'), results, puzzles)).toBeUndefined();
    expect(following(mixedRound('a'), results, [])).toBeUndefined();
  }
});

test('without a single puzzle there is no round that could be over', () => {
  for (const before of [[], strength(1500)]) {
    expect(() => following(mixedRound('a'), before, [])).toThrow('no puzzles');
  }
});
