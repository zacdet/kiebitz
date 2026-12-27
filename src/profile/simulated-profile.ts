// For tests: what the profile says about players whose true strengths are known.
import { measuredAreas } from '../exercise/puzzle';
import type { NewResult } from '../progress/result';
import { assess, estimate, strengthIn, type Profile } from '../rating/rating';
import { randomNumbers, solves } from '../rating/simulated-player';
import { barsOf, type Word } from './bars';

type Compared = (typeof measuredAreas)[number];

/** How many players there are in every case. */
export const players = 2000;

/** That many take a while, and even longer on a busy computer. */
export const patience = { timeout: 300_000 };

/**
 * A player for every number, each with a strength from 900 to 1900 to start from. What they do is
 * always the same for the same seed.
 */
export function* simulate(seed: number) {
  const random = randomNumbers(seed);
  for (let player = 0; player < players; player++) {
    yield { player, base: 900 + 1000 * random(), random };
  }
}

/**
 * What the profile says about players with these strengths, as they go on: after the test with its
 * 20 puzzles and after every mixed round, in which eight more measure, until there are 200 results
 * in every area.
 */
export function* play(
  strengths: Record<Compared, number>,
  random: () => number,
): Generator<{ words: Record<Compared, Word | undefined>; results: readonly NewResult[] }> {
  const results: NewResult[] = [];
  const own: Record<Compared, NewResult[]> = { tactics: [], calculation: [], endgame: [] };
  let profile = assess(results);
  for (let count = 20; count <= 604; count += 8) {
    while (results.length < count) {
      const area = measuredAreas[results.length % 3]!;
      // The app looks at the strength again after every puzzle. Later on, that changes nothing.
      const strength = count > 60 ? profile[area] : strengthIn(area, results);
      const rating = strength.rating - 70 + 50 * (random() - 0.5);
      const puzzle = { id: `${results.length}`, rating, deviation: 80, area };
      const solved = solves(strengths[area], puzzle, random);
      const result: NewResult = { kind: 'mixed', round: `${count}`, puzzle, solved, duration: 1 };
      results.push(result);
      own[area].push(result);
    }
    profile = lookAt(profile, own);
    const { tactics, calculation, endgame } = barsOf(profile);
    const words = { tactics: tactics.word, calculation: calculation.word, endgame: endgame.word };
    yield { words, results };
  }
}

/**
 * How many of the players who are this many points weaker in one area ever get which word: for that
 * area and for the two others, which are equally strong.
 */
export function behind(points: number, seed: number) {
  const count = { weakness: 0, others: { weakness: 0, strength: 0 } };
  for (const { player, base, random } of simulate(seed)) {
    const weak = measuredAreas[player % 3]!;
    const strengths = { tactics: base, calculation: base, endgame: base, [weak]: base - points };
    const [own, others] = [new Set<Word | undefined>(), new Set<Word | undefined>()];
    for (const { words } of play(strengths, random)) {
      for (const area of measuredAreas) (area === weak ? own : others).add(words[area]);
    }
    count.weakness += +own.has('weakness');
    count.others.weakness += +others.has('weakness');
    count.others.strength += +others.has('strength');
  }
  return {
    weakness: count.weakness / players,
    others: {
      weakness: count.others.weakness / players,
      strength: count.others.strength / players,
    },
  };
}

/** The same as `assess`, but only for what the words depend on. That takes half as long. */
const lookAt = (profile: Profile, own: Record<Compared, NewResult[]>): Profile => ({
  ...profile,
  tactics: estimate(own.tactics.slice(-200)),
  calculation: estimate(own.calculation.slice(-200)),
  endgame: estimate(own.endgame.slice(-200)),
});
