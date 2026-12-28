/**
 * Finds the board in a picture by its crossings: the 49 points where four squares meet. There, two
 * light and two dark corners lie opposite each other, in turn from one crossing to the next. Pieces
 * hardly ever cover them, and next to nothing else in a picture looks like that.
 */
import { free, sampleRows, type Area, type Picture } from './picture';

/** The picture is made at most this large before the search, so that it always takes about as long. */
const LARGEST = 1000;
/** But it never gets narrower than that. On a very long one, a board would become too small. */
const NARROWEST = 300;
/** On every level of the search, squares have from 10 to 20 points. Smaller ones are not found. */
const SMALLEST_SQUARE = 10;
/** A board may reach this many points out of the picture. Two rows of its squares are missing then. */
const OUTSIDE = 2 * SMALLEST_SQUARE;

/** What it takes to be a board. */
interface Demands {
  /** How much brighter light squares are at least. From twice that on, nothing gets better. */
  contrast: number;
  /** The share of the 49 crossings that have to be there. */
  crossings: number;
}

const ANYWHERE: Demands = { contrast: 5, crossings: 0.62 };
/** Somebody has said that there is a board. So it may be a pale one, or half covered. */
const IN_FRAME: Demands = { contrast: 1.5, crossings: 0.25 };

/** How bright the points of a picture are, from 0 to 255. */
interface Gray {
  width: number;
  height: number;
  data: Float32Array<ArrayBuffer>;
}

/**
 * Where a board seems to be. The more of its crossings are there the better, and the fewer are
 * missing on the picture. Those outside do not count.
 */
interface Candidate extends Area {
  score: number;
}

/** All boards in a picture, the clearest one first. */
export function findBoards(picture: Picture): Area[] {
  const { width, height } = picture;
  const large = LARGEST / Math.max(width, height);
  const scale = Math.min(1, Math.max(large, NARROWEST / Math.min(width, height)));
  const whole = { x: 0, y: 0, width, height };
  const columns = Math.round(width * scale);
  const rows = Math.round(height * scale);
  let candidates: Candidate[] = [];
  let gray = brightness(picture, whole, columns, rows);
  while (Math.min(gray.width, gray.height) >= 7 * SMALLEST_SQUARE) {
    // On a picture full of squares, there are too many of them for a single call.
    candidates = [...candidates, ...boardsAt(gray, whole, ANYWHERE)];
    const larger = gray;
    gray = halved(larger);
    free(larger.data);
  }
  return clearest(candidates).map((candidate) => refined(picture, candidate));
}

/** So many points a square has at first when somebody has drawn a frame. */
const COARSE = 14;

/** The board in a frame that somebody has drawn by hand. Its edges may be off by half a square. */
export function boardIn(picture: Picture, frame: Area): Area {
  const [across, down] = [frame.width / 8, frame.height / 8];
  const wide = {
    x: frame.x - across,
    y: frame.y - down,
    width: frame.width + 2 * across,
    height: frame.height + 2 * down,
  };
  const isNear = ({ x, y, width }: Area) =>
    Math.abs(x - frame.x) < across &&
    Math.abs(y - frame.y) < down &&
    Math.abs(x + width - frame.x - frame.width) < across;
  const gray = brightness(picture, wide, 10 * COARSE, 10 * COARSE);
  const [best] = clearest(boardsAt(gray, wide, IN_FRAME).filter(isNear));
  return refined(picture, best ?? frame);
}

/** All places for a board whose squares have from 10 to 20 points in this part of the picture. */
function boardsAt(gray: Gray, part: Area, demands: Demands): Candidate[] {
  const [across, down] = [part.width / gray.width, part.height / gray.height];
  const { places, signs, width, height } = crossings(gray, demands.contrast);
  const least = demands.crossings * 49;
  const found: Candidate[] = [];
  // For every place, how many of the seven crossings are there that begin with it
  const lines = new Float32Array(width * height);
  for (let square = SMALLEST_SQUARE; square < 2 * SMALLEST_SQUARE; square += 1 / 3) {
    const steps = Array.from({ length: 7 }, (_, i) => Math.round(i * square));
    const reach = steps[6]!;
    if (reach >= width || reach >= height) break;
    lines.fill(0);
    // One line of a board has at least as many of them as its lines have on average.
    const good = new Set<number>();
    for (let k = 0; k < places.length; k++) {
      const place = places[k]!;
      const x = place % width;
      for (let i = 0; i < 7 && steps[i]! <= x; i++) {
        if (x - steps[i]! >= width - reach) continue;
        const sum = (lines[place - steps[i]!]! += i % 2 ? -signs[k]! : signs[k]!);
        if (Math.abs(sum) >= least / 7) good.add(place - steps[i]!);
      }
    }
    const looked = new Set<number>();
    for (const place of good) {
      const row = Math.floor(place / width);
      for (let j = 0; j < 7 && steps[j]! <= row; j++) {
        const first = place - steps[j]! * width;
        if (row - steps[j]! >= height - reach || looked.has(first)) continue;
        looked.add(first);
        let sum = 0;
        for (let i = 0; i < 7; i++) {
          const line = lines[first + steps[i]! * width]!;
          sum += i % 2 ? -line : line;
        }
        if (sum < least) continue;
        const [x, y] = [(first % width) - OUTSIDE, row - steps[j]! - OUTSIDE];
        const within = (from: number, length: number) =>
          steps.filter((step) => from + step >= REACH && from + step < length - REACH).length;
        const missing = within(x, gray.width) * within(y, gray.height) - sum;
        found.push({
          score: sum - missing,
          x: part.x + (x - square) * across,
          y: part.y + (y - square) * down,
          width: 8 * square * across,
          height: 8 * square * down,
        });
      }
    }
  }
  free(lines);
  return found;
}

/** Of all candidates that lie on top of each other only the best one, and that one first. */
function clearest(candidates: Candidate[]): Candidate[] {
  const kept: Candidate[] = [];
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    if (!kept.some((other) => overlap(candidate, other))) kept.push(candidate);
  }
  return kept;
}

/** So many points around a place show whether four squares meet there. */
const REACH = 4;

/**
 * The places between four points where four squares meet: 1 where the upper left one is light, -1
 * where it is dark, and something in between where that is less certain. The places are counted with
 * a margin around the picture, so that a board can begin outside.
 */
function crossings({ data, width, height }: Gray, contrast: number) {
  const wide = width + 2 * OUTSIDE;
  // The corners are three by three points large, and one point away from the lines.
  const sums = new Float32Array(width * height);
  for (let y = 0; y < height - 2; y++) {
    for (let x = 0; x < width - 2; x++) {
      let sum = 0;
      for (let j = 0; j < 3; j++) {
        const at = (y + j) * width + x;
        sum += data[at]! + data[at + 1]! + data[at + 2]!;
      }
      sums[y * width + x] = sum / 9;
    }
  }
  const places: number[] = [];
  const signs: number[] = [];
  for (let y = REACH; y < height - REACH; y++) {
    for (let x = REACH; x < width - REACH; x++) {
      // One by one: as pairs, they would leave 100 MB of lists behind.
      const above = (y - REACH) * width + x;
      const below = (y + 1) * width + x;
      const upperLeft = sums[above - REACH]!;
      const upperRight = sums[above + 1]!;
      const lowerLeft = sums[below - REACH]!;
      const lowerRight = sums[below + 1]!;
      const light = Math.min(upperLeft, lowerRight) - Math.max(upperRight, lowerLeft);
      const dark = Math.min(upperRight, lowerLeft) - Math.max(upperLeft, lowerRight);
      const difference = Math.max(light, dark);
      if (difference <= contrast) continue;
      places.push((y + OUTSIDE) * wide + x + OUTSIDE);
      signs.push(Math.min(1, difference / contrast - 1) * (light > dark ? 1 : -1));
    }
  }
  free(sums);
  return { places, signs, width: wide, height: height + 2 * OUTSIDE };
}

function brightness(picture: Picture, area: Area, columns: number, rows: number): Gray {
  const data = new Float32Array(columns * rows);
  sampleRows(picture, area, columns, rows, (points, row) => {
    for (let i = 0; i < columns; i++) {
      data[row * columns + i] =
        0.299 * points[i * 3]! + 0.587 * points[i * 3 + 1]! + 0.114 * points[i * 3 + 2]!;
    }
  });
  return { width: columns, height: rows, data };
}

function halved({ data, width, height }: Gray): Gray {
  const [columns, rows] = [width >> 1, height >> 1];
  const half = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const at = 2 * y * width + 2 * x;
      const sum = data[at]! + data[at + 1]! + data[at + width]! + data[at + width + 1]!;
      half[y * columns + x] = sum / 4;
    }
  }
  return { width: columns, height: rows, data: half };
}

/** Whether two areas share more than a quarter of the smaller one. */
function overlap(a: Area, b: Area): boolean {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (across <= 0 || down <= 0) return false;
  return across * down > 0.25 * Math.min(a.width * a.height, b.width * b.height);
}

/** So many points a square has when the lines between the squares are measured. */
const FINE = 48;

/** The same board, but with its edges where the lines between the squares really are. */
function refined(picture: Picture, area: Area): Area {
  const square = { across: area.width / 8, down: area.height / 8 };
  // A bit more than the board, because the lines may be off by a third of a square.
  const wide = {
    x: area.x - square.across / 2,
    y: area.y - square.down / 2,
    width: area.width + square.across,
    height: area.height + square.down,
  };
  const gray = brightness(picture, wide, 9 * FINE, 9 * FINE);
  const across = fitted(gray, 1, 9 * FINE);
  const down = fitted(gray, 9 * FINE, 1);
  return {
    x: wide.x + (across.start / FINE) * square.across,
    y: wide.y + (down.start / FINE) * square.down,
    width: (across.step / FINE) * 8 * square.across,
    height: (down.step / FINE) * 8 * square.down,
  };
}

/** Where the first of nine lines is and how far apart they are, from the seven inside the board. */
function fitted({ data }: Gray, along: number, next: number): { start: number; step: number } {
  const positions = Array.from({ length: 7 }, (_, line) => {
    const expected = Math.round((line + 1.5) * FINE);
    let best = { at: expected, sum: 0 };
    const sums: number[] = [];
    for (let at = expected - FINE / 3; at <= expected + FINE / 3; at++) {
      let sum = 0;
      for (let row = 0; row < 8; row++) {
        const turn = (line + row) % 2 ? -1 : 1;
        for (let i = Math.round((row + 0.62) * FINE); i < (row + 1.38) * FINE; i += 2) {
          const before =
            (data[i * next + (at - 2) * along]! + data[i * next + (at - 3) * along]!) / 2;
          const after =
            (data[i * next + (at + 1) * along]! + data[i * next + (at + 2) * along]!) / 2;
          sum += Math.max(-30, Math.min(30, turn * (before - after)));
        }
      }
      sums.push(sum);
      if (sum > best.sum) best = { at, sum };
    }
    // The middle of all places that are nearly as good
    let [weight, moment] = [0, 0];
    sums.forEach((sum, i) => {
      const at = expected - FINE / 3 + i;
      if (sum < 0.8 * best.sum || Math.abs(at - best.at) > 3) return;
      weight += sum;
      moment += sum * at;
    });
    return { at: weight ? moment / weight : expected, sum: best.sum };
  });
  // A straight line through them, without those that lie far off.
  let used = positions.map((position, i) => ({ ...position, i })).filter(({ sum }) => sum > 0);
  let fit = { start: FINE / 2, step: FINE };
  for (let round = 0; round < 3 && used.length > 2; round++) {
    fit = lineThrough(used);
    const off = used.map(({ at, i }) => Math.abs(at - fit.start - (i + 1) * fit.step));
    const worst = Math.max(...off);
    if (worst < 1) break;
    used = used.filter((_, i) => off[i] !== worst);
  }
  return fit;
}

function lineThrough(points: { i: number; at: number }[]): { start: number; step: number } {
  const count = points.length;
  const middle = points.reduce((sum, { i }) => sum + i + 1, 0) / count;
  const average = points.reduce((sum, { at }) => sum + at, 0) / count;
  const [products, squares] = points.reduce(
    ([a, b], { i, at }) => [a + (i + 1 - middle) * (at - average), b + (i + 1 - middle) ** 2],
    [0, 0],
  );
  const step = products / squares;
  return { start: average - middle * step, step };
}
