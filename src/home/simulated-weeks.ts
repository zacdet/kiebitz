// For tests: players who always do what the start page suggests.
import type { Supply } from '../exercise/supply';
import { exercises } from '../practice/exercises';
import { dueNow, mistakes } from '../practice/mistakes';
import { START } from '../practice/results.test-support';
import { exerciseRound, mistakesRound } from '../practice/rounds';
import type { Recorded } from '../progress/progress';
import type { Area } from '../progress/result';
import { solves } from '../rating/simulated-player';
import { placementTest } from '../session/placement';
import { play } from '../session/play.test-support';
import { mixedRound, type Round } from '../session/round';
import { suggest, type Suggestion } from './suggestion';

/** The true strength in every area, in the round with this number. */
export type Strength = (area: Area, round: number) => number;

const HOUR = 60 * 60 * 1000;

/**
 * What the app suggests to a player in so many rounds, two every day. All puzzles are those the app
 * would give.
 */
export async function playWeeks(
  strength: Strength,
  rounds: number,
  random: () => number,
  supply: Supply,
): Promise<Suggestion[]> {
  const suggestions: Suggestion[] = [];
  const results: Recorded[] = [];
  for (let number = 0; number < rounds; number++) {
    const time = START + number * 12 * HOUR;
    const suggestion = await suggest(results, time, supply);
    suggestions.push(suggestion);
    const played = await play(
      await roundFor(suggestion, `${number}`, results, time, supply),
      (puzzle) => solves(strength(puzzle.area, number), puzzle, random),
      results,
      supply,
    );
    results.push(
      ...played.map((result, i): Recorded => {
        return { ...result, version: 1, id: `${number} ${i}`, time: time + i * 30_000 };
      }),
    );
  }
  return suggestions;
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
