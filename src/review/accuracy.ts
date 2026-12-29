import type { Color } from 'chessops/types';
import { opposite } from 'chessops/util';

/**
 * How close the moves of each side come to the best ones in a stretch of a game, from 0 to 100, the
 * way Lichess calculates it: https://lichess.org/page/accuracy
 *
 * For that it takes White's winning chances, from the position before the first of these moves on,
 * and who has made that one. A single move says nothing.
 */
export function accuracyOf(
  chances: readonly number[],
  first: Color,
): Partial<Record<Color, number>> {
  const count = chances.length - 1;
  if (count < 2) return {};
  const size = between(2, Math.floor(count / 10), 8);
  const moves = chances.slice(1).map((after, i) => {
    const side = i % 2 ? opposite(first) : first;
    const lost = side === 'white' ? chances[i]! - after : after - chances[i]!;
    // As many chances as that, up to the one after the move. The first moves share the first ones.
    const end = Math.max(size, i + 2);
    const weight = between(0.5, spread(chances.slice(end - size, end)), 12);
    return { side, weight, accuracy: accuracyAfter(lost) };
  });
  const of = (side: Color) => {
    const own = moves.filter((move) => move.side === side);
    const weighted =
      sum(own.map(({ accuracy, weight }) => accuracy * weight)) /
      sum(own.map(({ weight }) => weight));
    // This mean is lower the more they differ. So a few bad moves count for more than many good ones.
    const harmonic = own.length / sum(own.map(({ accuracy }) => 1 / Math.max(1, accuracy)));
    return (weighted + harmonic) / 2;
  };
  return { white: of('white'), black: of('black') };
}

/** The accuracy of a move that has given away so many points. If it has gained some, it is 100. */
const accuracyAfter = (lost: number): number =>
  between(0, 103.1668 * Math.exp(-0.04354 * lost) - 3.1669 + 1, 100);

/** How much these differ: their standard deviation. */
function spread(values: readonly number[]): number {
  const mean = sum(values) / values.length;
  return Math.sqrt(sum(values.map((value) => (value - mean) ** 2)) / values.length);
}

const sum = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

const between = (least: number, value: number, most: number): number =>
  Math.min(most, Math.max(least, value));
