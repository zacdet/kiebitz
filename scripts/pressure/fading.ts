import type { Color } from 'chessops/types';

/** How hard each side presses, in the position at the start and after every half-move of a game. */
export type Pressure = Record<Color, readonly number[]>;

/** So much of what was there before is left after every further move of the same side. */
export const KEPT = 0.7;

/**
 * Takes how hard every half-move presses for whoever has made it, from the position at the start on.
 * Both sides keep a line of their own: the difference of the two would be the same whether nobody
 * presses or both do. Where nobody can tell, everything stands.
 */
export function fading(strengths: readonly (number | undefined)[]): Pressure {
  const now: Record<Color, number> = { white: 0, black: 0 };
  const all = strengths.map((strength, ply) => {
    const side = ply % 2 ? 'white' : 'black';
    if (strength !== undefined) now[side] = KEPT * now[side] + (1 - KEPT) * strength;
    return { ...now };
  });
  return { white: all.map(({ white }) => white), black: all.map(({ black }) => black) };
}
