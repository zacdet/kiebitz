import type { Beginning } from './entry';
import json from './strengths.json' with { type: 'json' };

/** How strong somebody is in games, and how well that is known. */
export interface Strength {
  /** On the scale of the Elo against the computer. */
  elo: number;
  /** The standard error of it. */
  error: number;
}

/** By the version of the opponents, and then from the weakest to the strongest. */
export type Strengths = Record<string, Strength[]>;

const strengths: Strengths = json;

/**
 * How strong an opponent is. `pnpm opponents:measure` finds that out. Nobody knows it of a version
 * that has never been measured.
 */
export const strengthOf = ({ number, version }: Beginning['opponent']): Strength | undefined =>
  strengths[version]?.[number - 1];
