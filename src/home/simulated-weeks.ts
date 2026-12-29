// For tests: players who always do what the start page suggests.
import type { Supply } from '../exercise/supply';
import { finished, kept } from '../game/game.test-support';
import { summarize, type Summary } from '../game/summary';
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
 * What the app suggests to a player until so many rounds are played, twice every day. All puzzles
 * are those the app would give. In games a coin decides, because the opponent suits them.
 */
export async function playWeeks(
  strength: Strength,
  rounds: number,
  random: () => number,
  supply: Supply,
): Promise<Suggestion[]> {
  const suggestions: Suggestion[] = [];
  const results: Recorded[] = [];
  const games: Summary[] = [];
  const look = async () => ({ games, attempts: [] });
  for (let number = 0; number < rounds; number++) {
    let time = START + suggestions.length * 12 * HOUR;
    let suggestion = await suggest(results, time, supply, look);
    suggestions.push(suggestion);
    if (suggestion.kind === 'game') {
      const { entries } = finished(suggestion.opponent, random() < 0.5);
      games.unshift(...summarize(kept(`${time}`, entries, time)));
      time += 12 * HOUR;
      suggestion = await suggest(results, time, supply, look);
      suggestions.push(suggestion);
    }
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
    case 'game':
      throw new Error('There was a game just before');
    case 'exercise':
      return exerciseRound(
        exercises.find(({ key }) => key === suggestion.exercise)!,
        id,
      );
  }
}
