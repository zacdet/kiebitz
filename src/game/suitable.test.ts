import { expect, test } from 'vitest';
import type { NewResult } from '../progress/result';
import { eloOf } from '../rating/elo';
import { assess } from '../rating/rating';
import { finished, kept } from './game.test-support';
import { opponents, OPPONENTS_VERSION } from './opponents';
import { strengthOf } from './strength';
import { suitableFor } from './suitable';
import { summarize, type Summary } from './summary';

/** How strong each of the opponents is, from the weakest to the strongest. */
const elos = opponents.map(
  (_, i) => strengthOf({ number: i + 1, version: OPPONENTS_VERSION })!.elo,
);

/** Games against these opponents, the latest first. A minus says that the player has lost. */
const games = (...numbers: number[]): Summary[] =>
  summarize(
    numbers.toReversed().flatMap((number, i) => {
      const { entries } = finished(Math.abs(number), number > 0);
      return kept(`g${i}`, entries, i * 60_000);
    }),
  );

/** Every other of a hundred puzzles with this rating was solved. */
const solvesHalfOf = (rating: number): NewResult[] =>
  Array.from({ length: 100 }, (_, i) => ({
    kind: 'mixed',
    round: 'one',
    puzzle: { id: `${i}`, rating, deviation: 80, area: 'tactics' },
    solved: i % 2 === 0,
    duration: 1000,
  }));

test('whoever has an Elo gets the opponent against whom they come closest to half of the points', () => {
  const seen = new Set<number>();
  for (const played of [
    games(-1),
    games(2, -2, -2),
    games(1),
    games(4, -4),
    games(5, -5, 5, -5, 4, 4),
    games(6, 6, 6, -7),
    games(7, 7, 6),
    games(8, 8, 8, 8, 8, 8, 8),
  ]) {
    const { elo: own } = eloOf(played);
    const distances = elos.map((elo) => Math.abs(1 / (1 + 10 ** ((elo - own) / 400)) - 0.5));
    const closest = distances.indexOf(Math.min(...distances)) + 1;
    // The rating says something else, but only counts as long as there is no Elo.
    for (const results of [[], solvesHalfOf(1500)]) {
      expect(suitableFor(results, played), `${own}`).toEqual({
        opponent: closest,
        strength: own,
      });
    }
    seen.add(closest);
  }
  expect([...seen].sort(), 'the examples are not all alike').toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});

test('whoever loses the first game against the easiest one gets that one again', () => {
  expect(suitableFor([], games(-1)).opponent).toBe(1);
  expect(suitableFor([], games(1)).opponent).toBeGreaterThan(1);
});

test('without games that count, it is somebody who is rather too easy for that rating', () => {
  const seen = new Set<number>();
  for (let rating = 200; rating <= 3700; rating += 100) {
    const results = solvesHalfOf(rating);
    const { overall } = assess(results);
    const { opponent, strength } = suitableFor(results, []);
    expect(strength, 'how strict a halt is depends on the rating').toBe(overall.rating);
    // Whoever is at 1740 in puzzles is at about 1500 in games.
    const inGames = overall.rating - 240;
    if (opponent > 1) expect(elos[opponent - 1]).toBeLessThanOrEqual(inGames);
    if (opponent < 8) expect(elos[opponent]).toBeGreaterThan(inGames);
    seen.add(opponent);
  }
  expect([...seen]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});

test('whoever begins gets the easiest one, and a halt is as strict as for a rating of 1500', () => {
  expect(suitableFor([], [])).toEqual({ opponent: 1, strength: 1500 });
  // Free practice does not measure anything.
  const free = solvesHalfOf(2500).map((result): NewResult => ({ ...result, kind: 'free' }));
  expect(suitableFor(free, [])).toEqual({ opponent: 1, strength: 1500 });
});
