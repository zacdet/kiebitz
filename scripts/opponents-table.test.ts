import { describe, expect, test } from 'vitest';
import { ENGINE_VERSION } from '../src/engine/engine';
import { opponents, OPPONENTS_VERSION } from '../src/game/opponents';
import { strengthOf } from '../src/game/strength';
import { pointsIn, table, type Contestant } from '../src/game/test-games.test-support';
import {
  gamesToPlay,
  needsNewVersion,
  pairings,
  strengthsIn,
  tableOf,
  withStrengths,
} from './opponents-table';
import { fingerprints, type TestGame } from './test-games';

const numbers = opponents.map((_, i) => i + 1);

describe('the games that have to be played', () => {
  test('are at least 200 for each pairing, as many with White as with Black', () => {
    for (const { stronger, weaker } of pairings) {
      const own = gamesToPlay(pairings).filter(
        (one) => one.stronger === stronger && one.weaker === weaker,
      );
      const white = own.filter(({ colour }) => colour === 'white');
      expect(own.length, `${stronger} against ${weaker}`).toBeGreaterThanOrEqual(200);
      expect(white).toHaveLength(own.length / 2);
    }
  });

  test('all have a lot of their own, also those to try something out', () => {
    const both = [...gamesToPlay(pairings), ...gamesToPlay(pairings, true)];
    expect(new Set(both.map(({ lot }) => lot)).size).toBe(both.length);
  });
});

test('the table says who has won, how everybody plays, and how the first games went', () => {
  // First White gives the queen away. Then Black takes back a bishop, and White does not.
  const careless = 'e2e4 d7d5 d1g4 a7a6';
  const taking = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 h2h3 c8h3 a2a3';
  const games: TestGame[] = [
    { moves: careless, winner: 'white' },
    { moves: 'a2a3 a7a6' },
    { moves: taking, winner: 'black' },
    { moves: 'a2a4 a7a5', winner: 'white' },
    { moves: taking },
    { moves: careless, winner: 'white' },
  ];
  const all = gamesToPlay([
    { stronger: 2, weaker: 1, games: 2 },
    { stronger: 4, weaker: 3, games: 1 },
  ]);
  expect(tableOf(all.map((one, i) => ({ ...one, ...games[i]! })))).toEqual({
    pairings: [
      { stronger: 2, weaker: 1, results: { white: '1=', black: '10' } },
      { stronger: 4, weaker: 3, results: { white: '=', black: '0' } },
    ],
    habits: {
      1: { takesBack: 0, leavesQueen: 0 },
      // In one of its four games
      2: { takesBack: 1, leavesQueen: 0.25 },
      // In one of its two
      3: { takesBack: 1, leavesQueen: 0.5 },
      4: { takesBack: 0, leavesQueen: 0 },
    },
    games: [
      { white: 2, black: 1, lot: '2-1 white 0', moves: careless },
      { white: 1, black: 2, lot: '2-1 black 0', moves: taking },
      { white: 4, black: 3, lot: '4-3 white 0', moves: taking },
      { white: 3, black: 4, lot: '4-3 black 0', moves: careless },
    ],
  });
});

test('the strengths are counted from the anchor, which has 1320', () => {
  const strengths = strengthsIn([
    { stronger: 'anchor', weaker: 4, results: { white: '1=', black: '1=' } },
    { stronger: 5, weaker: 'anchor', results: { white: '10', black: '==' } },
  ]);
  // Three of four points are 191 points of Elo, and two of four are none.
  expect(strengths.get('anchor')).toEqual({ elo: 1320, error: 0 });
  expect(strengths.get(4)!.elo).toBeCloseTo(1320 - 190.85, 1);
  expect(strengths.get(5)!.elo).toBeCloseTo(1320, 1);
});

test('older versions keep their strengths, because somebody may have played against them', () => {
  const older = { 0: [{ elo: 500, error: 9 }], 1: [{ elo: 700, error: 8 }] };
  const found = new Map<Contestant, { elo: number; error: number }>([
    ['anchor', { elo: 1320, error: 0 }],
    ...numbers.map((number) => [number, { elo: 300 * number + 0.4, error: 9.6 }] as const),
  ]);
  const strengths = withStrengths(older, 1, found);
  expect(strengths[0]).toEqual([{ elo: 500, error: 9 }]);
  // Those of this version are new, in whole numbers and without the anchor.
  expect(strengths[1]).toHaveLength(8);
  expect(strengths[1]!.slice(0, 2)).toEqual([
    { elo: 300, error: 10 },
    { elo: 600, error: 10 },
  ]);
});

test('whoever plays differently than in the table needs a new version', () => {
  const written = { version: 3, engine: '19', fingerprints: { 1: 'a', 8: 'b', anchor: 'c' } };
  expect(needsNewVersion(written, written)).toBe(false);
  const other = { ...written, fingerprints: { ...written.fingerprints, 8: 'x' } };
  expect(needsNewVersion(written, other)).toBe(true);
  expect(needsNewVersion(written, { ...other, version: 4 })).toBe(false);
  // Another version of Stockfish finds other moves.
  expect(needsNewVersion(written, { ...written, engine: '20' })).toBe(true);
  // Nobody has ever played against the anchor.
  const measure = { ...written, fingerprints: { ...written.fingerprints, anchor: 'x' } };
  expect(needsNewVersion(written, measure)).toBe(false);
});

describe('what the test games have shown', () => {
  /** The share of the points that the stronger one of these two has got. */
  function shareOf(stronger: Contestant, weaker: Contestant): number {
    const { white, black } = table.pairings.find(
      (one) => one.stronger === stronger && one.weaker === weaker,
    )!.results;
    expect(white).toHaveLength(black.length);
    expect(white.length + black.length).toBeGreaterThanOrEqual(200);
    return pointsIn(white + black) / (white.length + black.length);
  }

  // The fingerprints take a second or two, and several on GitHub.
  test(
    'belongs to the opponents of today. If not, raise their version and measure again',
    { timeout: 30_000 },
    async () => {
      expect(table).toMatchObject({
        version: OPPONENTS_VERSION,
        engine: ENGINE_VERSION,
        fingerprints: await fingerprints(),
      });
    },
  );

  test('every opponent gets at least 70 % of the points against the next weaker one', () => {
    for (const number of numbers.slice(1)) {
      expect(shareOf(number, number - 1), `${number}`).toBeGreaterThanOrEqual(0.7);
    }
  });

  test('a program that thinks no further than one move beats the weakest one', () => {
    expect(shareOf('oneMove', 1)).toBeGreaterThanOrEqual(0.6);
  });

  test('easy is not silly: all of them mostly take back, and few give away their queen early', () => {
    for (const number of numbers) {
      const { takesBack, leavesQueen } = table.habits[number]!;
      expect(takesBack, `${number}`).toBeGreaterThan(0.6);
      expect(leavesQueen, `${number}`).toBeLessThan(0.25);
    }
  });

  test('the app knows how strong they are, and they reach from below 600 to above 2200', () => {
    const known = numbers.map((number) => strengthOf({ number, version: OPPONENTS_VERSION })!);
    const measured = withStrengths({}, OPPONENTS_VERSION, strengthsIn(table.pairings));
    expect(known).toEqual(measured[OPPONENTS_VERSION]);
    expect(known[0]!.elo).toBeLessThan(600);
    expect(known.at(-1)!.elo).toBeGreaterThan(2200);
  });
});
