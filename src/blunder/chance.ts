import { chance } from '../engine/chance';
import type { Score } from '../engine/engine';

/**
 * How fast the winning chances rise with the score, from this strength on. The better both sides
 * are, the more surely the same advantage wins.
 */
const steepness: readonly { from: number; is: number }[] = [
  { from: 2100, is: 0.0036 },
  { from: 1800, is: 0.0031 },
  { from: 1500, is: 0.0027 },
  { from: 1200, is: 0.0024 },
  { from: -Infinity, is: 0.0018 },
];

/** The winning chances of the side to move, from 0 to 100, in a game of players that strong. */
export const chanceFor = (score: Score, strength: number): number =>
  chance(score, steepness.find(({ from }) => strength >= from)!.is);
