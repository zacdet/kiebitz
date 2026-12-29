import type { Color } from 'chessops/types';
import type { Phase, Phases } from './phases';

/** The curve of a game for one side, in a room that is 100 wide and high. It begins at the top left. */
export interface Drawing {
  /** The curve itself. As long as the engine is still looking at the game, there may be gaps. */
  stretches: Point[][];
  /** How far each phase goes that the game has got to. */
  phases: { phase: Phase; from: number; to: number }[];
}

/** A position of the game. The better it is for this side, the higher it stands. */
export interface Point {
  x: number;
  y: number;
}

/** Takes the winning chances of White after every half-move, as in a `Review`. */
export function drawCurve(
  chances: readonly (number | undefined)[],
  side: Color,
  { middlegame, endgame }: Phases = {},
): Drawing {
  const last = chances.length - 1;
  const stretches: Point[][] = [];
  for (const [ply, chance] of chances.entries()) {
    if (chance === undefined) continue;
    if (chances[ply - 1] === undefined) stretches.push([]);
    stretches.at(-1)!.push({ x: xOf(ply, last), y: 100 - chanceFor(side, chance) });
  }
  const begun: [Phase, number | undefined][] = [
    ['opening', 0],
    ['middlegame', middlegame],
    ['endgame', endgame],
  ];
  const starts = begun.flatMap(([phase, ply]) =>
    ply === undefined ? [] : [{ phase, from: xOf(ply, last) }],
  );
  return {
    stretches,
    phases: starts
      .map(({ phase, from }, i) => ({ phase, from, to: starts[i + 1]?.from ?? 100 }))
      .filter(({ from, to }) => from < to),
  };
}

/** Where a position stands from left to right, after so many of all half-moves. */
export const xOf = (ply: number, last: number): number => (last ? (100 * ply) / last : 0);

/** What the winning chances of White are for this side. */
export const chanceFor = (side: Color, ofWhite: number): number =>
  side === 'white' ? ofWhite : 100 - ofWhite;

/** The position that is nearest to such a share of the whole width. */
export const plyAt = (share: number, last: number): number =>
  Math.round(Math.min(1, Math.max(0, share)) * last);
