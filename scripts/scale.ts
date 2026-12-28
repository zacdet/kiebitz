/** Puts everybody who has played against each other on one scale. */
import type { Strength } from '../src/game/strength';

/** How many points the first one has got against the second one, in how many games. */
export type Encounter<Who> = readonly [Who, Who, points: number, games: number];

/** Whoever is this much stronger than somebody else gets e times as many points. */
const SCALE = 400 / Math.log(10);

/**
 * The strengths that make these games the most likely, where a draw counts as half a point for both.
 * That of one is given, and the errors say how well it is known how far the others are from it. Each
 * of them has to be connected to that one by games.
 */
export function strengthsFrom<Who>(
  encounters: readonly Encounter<Who>[],
  given: { who: Who; elo: number },
): Map<Who, Strength> {
  const others = [...new Set(encounters.flatMap(([one, other]) => [one, other]))].filter(
    (who) => who !== given.who,
  );
  const elos = new Map(others.map((who) => [who, given.elo]));
  elos.set(given.who, given.elo);
  let errors: number[] = [];
  // Newton's method, beginning with everybody equally strong. It needs about ten steps.
  for (let step = 0; step < 50; step++) {
    const slopes = others.map(() => 0);
    const sharpness = others.map(() => others.map(() => 0));
    for (const [one, other, points, games] of encounters) {
      const share = 1 / (1 + Math.exp((elos.get(other)! - elos.get(one)!) / SCALE));
      // Without a limit, whoever has won every game would be infinitely strong.
      const surprise = Math.min(Math.max(points, 0.5), games - 0.5) - games * share;
      const weight = games * share * (1 - share);
      const [i, j] = [others.indexOf(one), others.indexOf(other)];
      for (const [own, their, sign] of [
        [i, j, 1],
        [j, i, -1],
      ] as const) {
        if (own < 0) continue;
        slopes[own]! += sign * surprise;
        sharpness[own]![own]! += weight;
        if (their >= 0) sharpness[own]![their]! -= weight;
      }
    }
    const inverse = inverted(sharpness);
    errors = inverse.map((row, i) => SCALE * Math.sqrt(row[i]!));
    for (const [i, row] of inverse.entries()) {
      const change = SCALE * row.reduce((sum, value, j) => sum + value * slopes[j]!, 0);
      elos.set(others[i]!, elos.get(others[i]!)! + change);
    }
  }
  const found = others.map((who, i): [Who, Strength] => [
    who,
    { elo: elos.get(who)!, error: errors[i]! },
  ]);
  return new Map([[given.who, { elo: given.elo, error: 0 }], ...found]);
}

/** The inverse of a matrix that is positive definite, so that no pivot is ever zero. */
function inverted(matrix: number[][]): number[][] {
  const size = matrix.length;
  // Gauss and Jordan: whatever turns the matrix into the one with ones, turns those into the inverse.
  const rows = matrix.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let i = 0; i < size; i++) {
    const pivot = rows[i]![i]!;
    rows[i] = rows[i]!.map((value) => value / pivot);
    for (let j = 0; j < size; j++) {
      if (j === i) continue;
      const factor = rows[j]![i]!;
      rows[j] = rows[j]!.map((value, k) => value - factor * rows[i]![k]!);
    }
  }
  return rows.map((row) => row.slice(size));
}
