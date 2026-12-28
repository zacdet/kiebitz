/** A picture, line by line. A large one takes up too much memory to have all of it at once. */
export interface Picture {
  width: number;
  height: number;
  /** So many numbers belong to each point. The first three are red, green and blue. */
  depth: number;
  /** The points of these lines, with numbers from 0 to 255. */
  lines(from: number, count: number): Points;
}

type Points = Uint8ClampedArray | Float32Array;

/** A part of a picture, in its points. The edges may lie between two of them, or outside. */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A part of a picture in another size, with all its points at once. */
export interface Sample extends Picture {
  /** Red, green and blue of every point. */
  data: Float32Array;
}

/** So many lines are read at once. */
const BLOCK = 64;

/**
 * Takes a part of a picture in so many columns and rows. Each new point is the average of all that
 * it covers. Browsers have ways of their own to make a picture smaller, so none of them is asked:
 * the same picture has to be the same everywhere. Outside, it goes on as it is at its edge.
 */
export function sample(
  picture: Picture,
  { x, y, width, height }: Area,
  columns: number,
  rows: number,
): Sample {
  const across = shares(x, width, columns, picture.width);
  const down = shares(y, height, rows, picture.height);
  const data = new Float32Array(columns * rows * 3);
  const line = new Float32Array(columns * 3);
  let block: { from: number; end: number; points: Points } | undefined;
  // Two rows may share a line of the picture. It is then the last one of the first row.
  let ready = -1;
  for (let row = 0; row < rows; row++) {
    for (let i = down.starts[row]!; i < down.starts[row + 1]!; i++) {
      const wanted = down.points[i]!;
      if (wanted !== ready) {
        if (!block || wanted < block.from || wanted >= block.end) {
          const end = Math.min(wanted + BLOCK, picture.height);
          block = { from: wanted, end, points: picture.lines(wanted, end - wanted) };
        }
        const at = (wanted - block.from) * picture.width * picture.depth;
        average(block.points, at, picture.depth, across, line);
        ready = wanted;
      }
      const share = down.shares[i]!;
      const to = row * columns * 3;
      for (let k = 0; k < line.length; k++) data[to + k]! += share * line[k]!;
    }
  }
  const lines = (from: number, count: number) =>
    data.subarray(from * columns * 3, (from + count) * columns * 3);
  return { width: columns, height: rows, depth: 3, lines, data };
}

function average(points: Points, start: number, depth: number, across: Shares, line: Float32Array) {
  for (let column = 0; column * 3 < line.length; column++) {
    // Not as a list, because there would be a new one for every point
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let i = across.starts[column]!; i < across.starts[column + 1]!; i++) {
      const at = start + across.points[i]! * depth;
      const share = across.shares[i]!;
      red += share * points[at]!;
      green += share * points[at + 1]!;
      blue += share * points[at + 2]!;
    }
    line[column * 3] = red;
    line[column * 3 + 1] = green;
    line[column * 3 + 2] = blue;
  }
}

/** Which old points go into each new one, and how much of each. */
interface Shares {
  /** Where those of each new point begin in the lists. There is one more, for the end. */
  starts: Int32Array;
  points: Int32Array;
  shares: Float32Array;
}

/** Divides a part of a line that has `length` points into `count` equal ones. */
function shares(from: number, size: number, count: number, length: number): Shares {
  const starts = new Int32Array(count + 1);
  const points: number[] = [];
  const parts: number[] = [];
  const step = size / count;
  for (let i = 0; i < count; i++) {
    // Whatever lies outside takes the point at the edge.
    const start = Math.min(Math.max(from + i * step, 0), length - 1e-3);
    const end = Math.max(Math.min(from + (i + 1) * step, length), start + 1e-3);
    for (let point = Math.floor(start); point < end && point < length; point++) {
      points.push(point);
      parts.push((Math.min(end, point + 1) - Math.max(start, point)) / (end - start));
    }
    starts[i + 1] = points.length;
  }
  return { starts, points: Int32Array.from(points), shares: Float32Array.from(parts) };
}
