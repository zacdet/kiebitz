import type { BeginningHere } from './entry';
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

const measured: Strengths = json;

/**
 * How strong everybody is who can be chosen, from the weakest to the strongest. This is the latest
 * version of the opponents, but to know it, nobody has to load what they need for playing.
 */
export const strengths: readonly Strength[] = Object.values(measured).at(-1)!;

/**
 * How strong an opponent is. `pnpm opponents:measure` finds that out. Nobody knows it of a version
 * that has never been measured.
 */
export const strengthOf = ({ number, version }: BeginningHere['opponent']): Strength | undefined =>
  measured[version]?.[number - 1];
