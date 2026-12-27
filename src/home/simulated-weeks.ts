// For tests: players who always do what the start page suggests.
import type { Supply } from '../exercise/supply';
import { exercises } from '../practice/exercises';
import { dueNow, mistakes } from '../practice/mistakes';
import { exerciseRound, mistakesRound } from '../practice/rounds';
import type { Recorded } from '../progress/progress';
import type { Area } from '../progress/result';
import { solves } from '../rating/simulated-player';
import { placementTest } from '../session/placement';
import { following, mixedRound, type Round, type Step } from '../session/round';
import { suggest, type Suggestion } from './suggestion';

/** The true strength in every area, in the round with this number. */
export type Strength = (area: Area, round: number) => number;

const HOUR = 60 * 60 * 1000;

/** Any evening */
const START = Date.UTC(2026, 0, 1, 18);

/**
 * What the app suggests to a player in so many rounds, two every day, and what comes of it. All
 * puzzles are those the app would give.
 */
export async function* playWeeks(
  strength: Strength,
  rounds: number,
  random: () => number,
  supply: Supply,
): AsyncGenerator<{ suggestion: Suggestion; solved: number; results: readonly Recorded[] }> {
  const results: Recorded[] = [];
  for (let number = 0; number < rounds; number++) {
    let time = START + number * 12 * HOUR;
    const suggestion = await suggest(results, time, supply);
    const round = await roundFor(suggestion, `${number}`, results, time, supply);
    let step: Step | undefined;
    let solved = 0;
    while ((step = await following(round, results, supply))) {
      const { id, rating, deviation, area } = step.puzzle;
      const puzzle = { id, rating, deviation, area };
      const isSolved = solves(strength(area, number), puzzle, random);
      solved += +isSolved;
      results.push({
        ...round.occasion,
        version: 1,
        id: `${number} ${step.place}`,
        time: (time += 30_000),
        puzzle,
        solved: isSolved,
        duration: 20_000,
      });
    }
    yield { suggestion, solved, results };
  }
}

async function roundFor(
  suggestion: Suggestion,
  id: string,
  results: readonly Recorded[],
  now: number,
  supply: Supply,
): Promise<Round> {
  switch (suggestion.kind) {
    case 'test':
      return placementTest(id);
    case 'mixed':
      return mixedRound(id);
    case 'mistakes':
      return (await mistakesRound(dueNow(mistakes(results), now), id, supply))!;
    case 'exercise':
      return exerciseRound(
        exercises.find(({ key }) => key === suggestion.exercise)!,
        id,
      );
  }
}
