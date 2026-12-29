import { expect, test } from 'vitest';
import { puzzles } from '../../content/packs.test-support';
import type { Area, NewResult, Occasion } from '../progress/result';
import {
  assess,
  estimate,
  LOWEST,
  mostLikely,
  range,
  strengthIn,
  trailOf,
  type Trial,
} from './rating';
import { randomNumbers, solves } from './simulated-player';

/** Attempts at puzzles with these ratings. A minus says that the puzzle was not solved. */
const attempts = (ratings: number[], deviation = 80): NewResult[] =>
  ratings.map((rating, i) => ({
    kind: 'mixed',
    round: 'a round',
    puzzle: { id: `${i}`, rating: Math.abs(rating), deviation, area: 'tactics' },
    solved: rating > 0,
    duration: 1000,
  }));

const upTo = (count: number, rating: (i: number) => number) =>
  Array.from({ length: count }, (_, i) => rating(i));

/**
 * The same by brute force, with nothing from the code under test: how likely the results are for
 * every strength from 0 to 3000. The true ratings of the puzzles are not known, so that is averaged
 * over all of them in steps of half a standard deviation; smaller ones make no difference. Before
 * the first result, a strength of 1500 is the most likely, with a standard deviation of 500.
 */
function search(results: NewResult[]): { rating: number; error: number } {
  const steps = upTo(21, (i) => (i - 10) / 2);
  const weights = steps.map((step) => Math.exp((-step * step) / 2));
  const total = weights.reduce((sum, weight) => sum + weight);
  const likelihood = (strength: number) => {
    let sum = -(((strength - 1500) / 500) ** 2) / 2;
    for (const { puzzle, solved } of results) {
      const chance = steps.reduce((chance, step, i) => {
        const rating = puzzle.rating + step * puzzle.deviation;
        return chance + weights[i]! / (1 + 10 ** ((rating - strength) / 400));
      }, 0);
      sum += Math.log(solved ? chance / total : 1 - chance / total);
    }
    return sum;
  };
  const all = upTo(3001, likelihood);
  const rating = all.indexOf(Math.max(...all));
  // How sharp the peak is tells how well the strength is known.
  const bend = all[rating - 1]! - 2 * all[rating]! + all[rating + 1]!;
  return { rating, error: 1 / Math.sqrt(-bend) };
}

test.each([
  ['one solved puzzle', attempts([1500])],
  ['one that was not solved', attempts([-1500])],
  ['everything solved', attempts(upTo(20, (i) => 1430 + 60 * i))],
  ['nothing solved', attempts(upTo(20, (i) => -1430 + 40 * i))],
  ['a mixed list', attempts([1430, -1620, 1500, 1580, -1690, -1600, 1490, 1530, -1610, 1520])],
  ['puzzles that are far too easy', attempts([-900, ...upTo(19, () => 900)])],
  ['ratings that are less certain', attempts([1350, -1350, 1350, 1650, -1650, 1650, 1900], 150)],
  ['as many as count', attempts(upTo(200, (i) => (i % 5 < 3 ? 1 : -1) * (1700 + (i % 7) * 20)))],
])('the most likely strength and its standard error are those a search finds: %s', (_, results) => {
  const expected = search(results);
  const { rating, error, count } = estimate(results);
  // The search only looks at whole numbers.
  expect(Math.abs(rating - expected.rating), `${rating}, not ${expected.rating}`).toBeLessThan(1);
  expect(Math.abs(error / expected.error - 1), `${error}, not ${expected.error}`).toBeLessThan(
    0.005,
  );
  expect(count).toBe(results.length);
});

test('half a point is half of a win and half of a loss', () => {
  const start = { strength: 1000, error: 500 };
  const drawn: Trial = { strength: 1280, error: 10, points: 0.5 };
  // Two draws say as much as one win and one loss, however uncertain the other strength is.
  for (const error of [0, 10, 250]) {
    const of = (...points: number[]) =>
      mostLikely(
        points.map((points) => ({ ...drawn, error, points })),
        start,
      );
    const [draws, both] = [of(0.5, 0.5), of(1, 0)];
    expect(draws.strength).toBeCloseTo(both.strength, 6);
    expect(draws.error).toBeCloseTo(both.error, 6);
  }
  // Whoever draws all the time is as strong as the others.
  const many = Array.from({ length: 100 }, () => drawn);
  expect(Math.abs(mostLikely(many, start).strength - 1280)).toBeLessThan(5);
});

test('before the first result, nothing is known', () => {
  expect(estimate([])).toEqual({ rating: 1500, error: 500, count: 0 });
});

test('what else is known about a player can come in as the start', () => {
  const start = { rating: 1900, error: 65 };
  expect(estimate([], start)).toEqual({ ...start, count: 0 });
  // One result hardly changes what is known that well.
  const { rating, error } = estimate(attempts([-1900]), start);
  expect(rating).toBeGreaterThan(1880);
  expect(rating).toBeLessThan(1900);
  expect(error).toBeLessThan(65);
});

test('absurd numbers in a file do not break the rating', () => {
  const absurd = [1500, 1e4, -1e4, 1e300, -1e300].flatMap((rating) =>
    [0, 1000, 5000, 1e300].flatMap((deviation) =>
      attempts([1, -1], deviation).map((one) => ({ ...one, puzzle: { ...one.puzzle, rating } })),
    ),
  );
  const many = attempts(
    upTo(40, (i) => (i % 2 ? 1500 : -1500)),
    2000,
  );
  for (const results of [...absurd.map((one) => [one]), absurd, many]) {
    const { rating, error } = estimate(results);
    expect(Math.abs(rating), JSON.stringify(results)).toBeLessThan(10000);
    expect(error, JSON.stringify(results)).toBeGreaterThan(0);
    expect(error, JSON.stringify(results)).toBeLessThanOrEqual(500);
  }
});

/** Results that count, and what they lead to. */
const counting = attempts([1430, -1620, 1500, 1580, -1690]);
const expected = assess(counting);

/** The same results for another occasion. They are all solved, so that they would raise a rating. */
const inside = (occasion: Occasion, name = '') =>
  counting.map(({ puzzle, duration }): NewResult => ({
    ...occasion,
    puzzle: { ...puzzle, id: name + puzzle.id },
    solved: true,
    duration,
  }));
const free = inside({ kind: 'free' }, 'free ');
const exercise = inside({ kind: 'exercise', round: 'x', exercise: 'fork' }, 'exercise ');

test.each([
  ['free practice', [...free, ...counting, ...free]],
  ['an exercise', [...exercise, ...counting, ...exercise]],
  ['a second attempt', [...counting, ...inside({ kind: 'mixed', round: 'later' })]],
])('%s changes nothing in the rating', (_, results) => {
  expect(assess(results)).toEqual(expected);
});

test('after free practice, the same puzzle in a mixed round is a second attempt', () => {
  expect(assess([...inside({ kind: 'free' }), ...counting])).toEqual(assess([]));
});

test('the test counts like a mixed round', () => {
  const test = counting.map((result): NewResult => ({ ...result, kind: 'test', round: 'test' }));
  expect(assess(test)).toEqual(expected);
});

const of = (area: Area, results: NewResult[]) =>
  results.map((result) => ({
    ...result,
    puzzle: { ...result.puzzle, id: `${area} ${result.puzzle.id}`, area },
  }));

test('every area has its own estimate, and three of them make up the rating', () => {
  const tactics = of('tactics', attempts([1430, -1620, 1500]));
  const calculation = of('calculation', attempts([-1300, -1250]));
  const endgame = of('endgame', attempts([1700, 1800, 1900, -2000]));
  const strategy = of('strategy', attempts([1650, 1650, 1900, 2100, 2100], 150));
  const opening = of('opening', attempts([-800]));
  const measured = [...tactics, ...calculation, ...endgame];
  expect(assess([...measured, ...strategy, ...opening])).toEqual({
    overall: estimate(measured),
    tactics: estimate(tactics),
    calculation: estimate(calculation),
    endgame: estimate(endgame),
    strategy: estimate(strategy),
  });
});

test('only the latest 200 results count, in each area as well as altogether', () => {
  const old = attempts(upTo(50, (i) => -900 - i)).map((result) => ({
    ...result,
    puzzle: { ...result.puzzle, id: `old ${result.puzzle.id}` },
  }));
  const latest = attempts(upTo(200, (i) => (i % 5 < 3 ? 1 : -1) * (1700 + (i % 7) * 20)));
  const { overall, tactics } = assess([...old, ...latest]);
  expect(overall).toEqual(estimate(latest));
  expect(tactics).toEqual(estimate(latest));

  const { overall: rating, tactics: former } = assess([...latest, ...of('endgame', old)]);
  expect(rating).toEqual(estimate([...latest.slice(50), ...of('endgame', old)]));
  expect(former).toEqual(estimate(latest));
});

/** Results with these ratings for an occasion. No puzzle comes twice. */
const given = (occasion: Occasion, name: string, ratings: number[], area: Area = 'tactics') =>
  attempts(ratings).map(({ puzzle, solved, duration }): NewResult => ({
    ...occasion,
    puzzle: { ...puzzle, id: `${name} ${puzzle.id}`, area },
    solved,
    duration,
  }));

test('the trail has the rating after every round that measures', () => {
  const first = given({ kind: 'test', round: 'a' }, 'a', [1430, -1620, 1500]);
  const second = given({ kind: 'mixed', round: 'b' }, 'b', [1700, -1900], 'endgame');
  const third = given({ kind: 'mixed', round: 'c' }, 'c', [-1200, -1300], 'calculation');
  expect(trailOf([])).toEqual([]);
  expect(trailOf([...first, ...second, ...third])).toEqual([
    estimate(first),
    estimate([...first, ...second]),
    estimate([...first, ...second, ...third]),
  ]);
});

test('nothing else shows up in the trail', () => {
  const first = given({ kind: 'mixed', round: 'a' }, 'a', [1430, -1620, 1500]);
  const results = [
    ...given({ kind: 'mixed', round: 'only strategy' }, 'space', [1350], 'strategy'),
    ...given({ kind: 'free' }, 'free', [2000, 2100]),
    ...first,
    ...given({ kind: 'exercise', round: 'x', exercise: 'fork' }, 'fork', [1800, 1900]),
    // All of these had been tried before.
    ...first.map((result): NewResult => ({ ...result, kind: 'mixed', round: 'again' })),
  ];
  expect(trailOf(results)).toEqual([estimate(first)]);
});

test('the trail ends with the rating of today, whatever the rounds are like', () => {
  const random = randomNumbers(3);
  const areas = ['tactics', 'calculation', 'endgame', 'strategy'] as const;
  // Far more than count, and two devices are always in the middle of a round.
  const results = upTo(700, (i) => i).flatMap((i) => {
    const kind = i % 90 < 80 ? 'mixed' : 'test';
    const occasion: Occasion = { kind, round: `${Math.floor(i / 20)} on ${i % 2}` };
    const rating = Math.round(1300 + 500 * random());
    return given(occasion, `${i}`, [random() < 0.6 ? rating : -rating], areas[i % 4]);
  });
  const roundOf = (result: NewResult) =>
    'round' in result && result.puzzle.area !== 'strategy' && result.round;
  const ends = results.flatMap((result, i) => {
    const round = roundOf(result);
    return round && !results.slice(i + 1).some((other) => roundOf(other) === round) ? [i + 1] : [];
  });
  expect(ends).toHaveLength(70);
  expect(trailOf(results)).toEqual(ends.map((end) => assess(results.slice(0, end)).overall));
  expect(trailOf(results).at(-1)).toEqual(assess(results).overall);
});

/** A player who is good at tactics, and has not tried anything else. */
const tactics = attempts([1900, 1950, 2000, 2050, -2100, 1950, 2000, -2050, 1900, 2000]);
const { overall } = assess(tactics);

test('puzzles are chosen by the rating in an area without results', () => {
  expect(strengthIn('endgame', []).rating).toBe(1500);
  expect(strengthIn('endgame', tactics).rating).toBeCloseTo(overall.rating);
});

test('the more results there are in an area, the more they count for choosing its puzzles', () => {
  const endgame = of('endgame', attempts(upTo(100, (i) => (i % 2 ? 1300 : -1300))));
  const strengths = [4, 20, 100].map(
    (count) => strengthIn('endgame', [...tactics, ...endgame.slice(0, count)]).rating,
  );
  expect(strengths).toEqual(strengths.toSorted((a, b) => b - a));
  expect(strengths[0]).toBeLessThan(overall.rating - 50);
  expect(strengths[2]).toBeLessThan(1350);
});

test('strategy has a scale of its own, for choosing puzzles as well', () => {
  const strategy = of('strategy', attempts([1350, 1350, -1650], 150));
  expect(strengthIn('strategy', tactics)).toEqual(estimate([]));
  expect(strengthIn('strategy', [...tactics, ...strategy])).toEqual(estimate(strategy));
  expect(strengthIn('tactics', [...tactics, ...strategy])).toEqual(strengthIn('tactics', tactics));
});

test('what players say about themselves counts less with every result', () => {
  const start = { rating: 900, error: 300 };
  expect(strengthIn('tactics', [], start).rating).toBe(900);
  const [with10, without] = [strengthIn('tactics', tactics, start), strengthIn('tactics', tactics)];
  expect(without.rating - with10.rating).toBeGreaterThan(20);
  expect(without.rating - with10.rating).toBeLessThan(250);
});

test('free practice changes nothing about which puzzles are chosen', () => {
  const free = tactics.map(({ puzzle, solved, duration }): NewResult => ({
    kind: 'free',
    puzzle: { ...puzzle, id: `free ${puzzle.id}`, rating: 2400 },
    solved,
    duration,
  }));
  expect(strengthIn('tactics', [...free, ...tactics])).toEqual(strengthIn('tactics', tactics));
});

test('the lowest rating that is shown as a number is about that of the easiest puzzle', () => {
  const easiest = Math.min(...puzzles.map(({ rating }) => rating));
  expect(Math.abs(easiest - LOWEST)).toBeLessThan(10);
});

test('the range contains the true strength in 19 of 20 cases', () => {
  const random = randomNumbers(7);
  const players = 2000;
  let contained = 0;
  for (let player = 0; player < players; player++) {
    const strength = 1100 + 800 * random();
    const results = attempts(
      upTo(30, () => {
        const rating = strength + 500 * (random() - 0.5);
        return solves(strength, { rating, deviation: 80 }, random) ? rating : -rating;
      }),
    );
    const { overall } = assess(results);
    if (Math.abs(strength - overall.rating) <= range(overall)) contained++;
  }
  expect(contained / players).toBeGreaterThan(0.935);
  expect(contained / players).toBeLessThan(0.965);
});

test.each([
  [
    'a few results',
    40,
    {
      overall: { rating: 1556.1288868122592, error: 111.3299787108666, count: 15 },
      tactics: { rating: 1451.1279796473518, error: 185.90563291059013, count: 5 },
      calculation: { rating: 1636.3996279513462, error: 198.1679641193119, count: 5 },
      endgame: { rating: 1563.0235051194238, error: 171.33391916602304, count: 5 },
      strategy: { rating: 1855.9796607633966, error: 190.48084757097484, count: 5 },
    },
  ],
  [
    'more than count',
    1500,
    {
      overall: { rating: 1637.9203805401999, error: 31.06162173717667, count: 200 },
      tactics: { rating: 1645.461414532049, error: 34.14392989598144, count: 168 },
      calculation: { rating: 1620.5542303049588, error: 33.892112798130555, count: 168 },
      endgame: { rating: 1599.6410183724554, error: 33.46930421584443, count: 168 },
      strategy: { rating: 1557.1950785734437, error: 33.20623442793721, count: 168 },
    },
  ],
])('the rating is still what it was before there was an Elo: %s', (_, count, before) => {
  const occasions: Occasion[] = [
    { kind: 'test', round: 'test' },
    { kind: 'mixed', round: 'first' },
    { kind: 'exercise', round: 'forks', exercise: 'fork' },
    { kind: 'free' },
    { kind: 'mixed', round: 'second' },
  ];
  const areas = ['tactics', 'calculation', 'endgame', 'strategy', 'opening'] as const;
  const results = upTo(count, (i) => i).map((i): NewResult => {
    const rating = 1100 + ((i * 137) % 800);
    return {
      ...occasions[Math.floor(i / 5) % 5]!,
      // The last hundred of 1,500 are second attempts.
      puzzle: { id: `${i % 1400}`, rating, deviation: 60 + ((i * 31) % 90), area: areas[i % 5]! },
      solved: (i * 53) % 100 < 60 - (rating - 1500) / 20,
      duration: 1000,
    };
  });
  const profile = assess(results);
  // The numbers come from commit 918e683. Another processor may round the last digit differently.
  for (const [area, { rating, error, count }] of Object.entries(before)) {
    const now = profile[area as keyof typeof profile];
    expect(now.rating, area).toBeCloseTo(rating, 8);
    expect(now.error, area).toBeCloseTo(error, 8);
    expect(now.count, area).toBe(count);
  }
});
