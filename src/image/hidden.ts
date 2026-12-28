/**
 * Finds the squares that one cannot see: they lie outside the picture, or there is something else on
 * top of them, such as a window with the outcome of a game. The net would call them empty.
 */
import type { Area, Picture, Sample } from './picture';

/**
 * At least so much of a square has to be on the picture, across as well as down. Of boards that are
 * cut off further, the net has not learned anything.
 */
const ENOUGH = 0.45;
/** Where four squares meet, they differ at least this much, compared with the other places. */
const CLEAR = 0.3;
/** Squares have to be this much brighter than others, or there is no telling them apart. */
const CONTRAST = 1.5;

/**
 * Takes the picture, where the board is on it, and the board by itself with a margin as wide as a
 * square. It gives back the places, counted from the upper left corner of the board on.
 */
export function hiddenSquares(picture: Picture, board: Area, near: Sample): number[] {
  const columns = shares(board.x, board.width, picture.width);
  const rows = shares(board.y, board.height, picture.height);
  const isSeen = pattern(near);
  return Array.from({ length: 64 }, (_, place) => place).filter((place) => {
    const [column, row] = [place % 8, Math.floor(place / 8)];
    return columns[column]! < ENOUGH || rows[row]! < ENOUGH || !isSeen(column, row);
  });
}

/** How much of each of the eight columns or rows is on a picture that is this long. */
const shares = (from: number, size: number, length: number): number[] =>
  Array.from({ length: 8 }, (_, i) => {
    const [begin, end] = [from + (i * size) / 8, from + ((i + 1) * size) / 8];
    return (Math.min(end, length) - Math.max(begin, 0)) / (end - begin);
  });

/**
 * Whether a square belongs to what one sees of the board: where it meets three others, these are
 * light and dark in turn. How it looks itself does not matter, because the last move may be marked.
 */
function pattern(near: Sample): (column: number, row: number) => boolean {
  const size = near.width / 10;
  /** How bright a square is in one of its corners, next to the lines but not on them. */
  const corner = (column: number, row: number, x: number, y: number) => {
    const [middleX, middleY] = [(1 + x) * size, (1 + y) * size];
    const [left, top] = [
      middleX + (column < x ? -0.14 : 0.05) * size,
      middleY + (row < y ? -0.14 : 0.05) * size,
    ].map(Math.round) as [number, number];
    let sum = 0;
    const wide = Math.round(0.09 * size);
    for (let line = top; line < top + wide; line++) {
      for (let at = (line * near.width + left) * 3; at < (line * near.width + left + wide) * 3;) {
        sum += 0.299 * near.data[at++]! + 0.587 * near.data[at++]! + 0.114 * near.data[at++]!;
      }
    }
    return sum / wide ** 2;
  };
  /** How much brighter the light ones of the squares that meet at a point are than the dark ones. */
  const contrast = (x: number, y: number, without?: [column: number, row: number]) => {
    let [light, dark] = [Infinity, -Infinity];
    for (const [column, row] of [
      [x - 1, y - 1],
      [x, y - 1],
      [x - 1, y],
      [x, y],
    ] as const) {
      if (without?.[0] === column && without[1] === row) continue;
      const bright = corner(column, row, x, y);
      if ((column + row) % 2) dark = Math.max(dark, bright);
      else light = Math.min(light, bright);
    }
    return light - dark;
  };
  const inside = [1, 2, 3, 4, 5, 6, 7];
  const all = inside.flatMap((y) => inside.map((x) => contrast(x, y))).sort((a, b) => b - a);
  // A quarter of them is better than this one, also if half of the board is covered.
  const usual = all[12]!;
  if (usual < CONTRAST) return () => true;
  return (column, row) =>
    [column, column + 1].some((x) =>
      [row, row + 1].some(
        (y) =>
          inside.includes(x) && inside.includes(y) && contrast(x, y, [column, row]) > CLEAR * usual,
      ),
    );
}
