/**
 * The net that says what stands on the squares of a board. It looks at every square by itself
 * first, and then at all 64 together: a set of pieces that it has never seen explains itself when
 * eight of its pieces look the same. scripts/recogniser/ teaches it, and what it has learned is in
 * one file.
 */

/** What there may be on a square, as FEN writes it. The first one stands for nothing. */
export const CLASSES = '.KQRBNPkqrbnp';
/** A square is made this many points wide and high for the net. */
export const TILE = 32;

/** The signs along the edges of a board. A smaller net tells them from each other. */
export const SIGNS = '12345678abcdefgh';
/** The part of the picture in which there may be a sign is made this wide and high. */
export const SIGN = 20;

/** What a net has learned: lists of numbers by their names, with how long each side of them is. */
export type Weights = ReadonlyMap<string, { shape: number[]; data: Float32Array }>;

/** The beginning of the file: what is in there, and where. */
interface Entry {
  name: string;
  shape: number[];
  /** Where it begins, in bytes after this description. */
  at: number;
  /** Large lists are written as whole numbers up to 127, with a factor for each of their rows. */
  factors?: number[];
}

export function readWeights(file: ArrayBuffer): Weights {
  const length = new DataView(file).getUint32(0, true);
  const entries: Entry[] = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length)));
  return new Map(
    entries.map(({ name, shape, at, factors }) => {
      const count = shape.reduce((product, side) => product * side, 1);
      const from = 4 + length + at;
      if (!factors) {
        const bytes = file.slice(from, from + 4 * count);
        return [name, { shape, data: new Float32Array(bytes) }];
      }
      const whole = new Int8Array(file, from, count);
      const row = count / factors.length;
      const data = new Float32Array(count);
      // With Float32Array.from, WebKit would need 20 MB more for a moment.
      for (let i = 0; i < count; i++) data[i] = whole[i]! * factors[Math.floor(i / row)]!;
      return [name, { shape, data }];
    }),
  );
}

/**
 * How likely each class is on each of the 64 squares, one after the other. It takes the points of
 * the whole board, eight tiles wide and high, with red, green and blue for each.
 */
export function classify(board: Float32Array, weights: Weights): Float32Array {
  const tiles = tilesOf(board);
  const lists: Lists = new Map();
  const seen = tiles.map((tile) => lookAt(tile, TILE, 'square', weights, lists));
  const features = seen[0]!.length;
  let all: Float32Array = new Float32Array(64 * features);
  seen.forEach((one, square) => all.set(one, square * features));
  for (let layer = 0; weights.has(`together${layer}.look.weight`); layer++) {
    all = together(all, `together${layer}`, weights);
  }
  const scores = linear(all, 'classes', weights);
  for (let square = 0; square < 64; square++) {
    toShares(scores.subarray(square * CLASSES.length, (square + 1) * CLASSES.length));
  }
  return scores;
}

/** How likely each of the signs is on a small part of the picture. The last one is for none. */
export function readSign(points: Float32Array, weights: Weights): Float32Array {
  const gray = Float32Array.from(
    { length: SIGN * SIGN },
    (_, i) => 0.299 * points[i * 3]! + 0.587 * points[i * 3 + 1]! + 0.114 * points[i * 3 + 2]!,
  );
  const { mean, spread } = evenness(gray, 4);
  const evened = gray.map((value) => (value - mean) / spread);
  const scores = linear(lookAt(evened, SIGN, 'sign', weights, new Map()), 'signs', weights);
  toShares(scores);
  return scores;
}

/** The points of each square, one colour after the other. How bright the picture is, is taken out. */
function tilesOf(board: Float32Array): Float32Array[] {
  const { mean, spread } = evenness(board, 5);
  return Array.from({ length: 64 }, (_, square) => {
    const [left, top] = [(square % 8) * TILE, Math.floor(square / 8) * TILE];
    const tile = new Float32Array(3 * TILE * TILE);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const from = ((top + y) * 8 * TILE + left + x) * 3;
        for (let colour = 0; colour < 3; colour++) {
          const value = (board[from + colour]! - mean) / spread;
          tile[(colour * TILE + y) * TILE + x] = value;
        }
      }
    }
    return tile;
  });
}

/** The average of all points, and how far they are from it on average, but at least so much. */
function evenness(points: Float32Array, least: number): { mean: number; spread: number } {
  let sum = 0;
  let squares = 0;
  for (const value of points) {
    sum += value;
    squares += value * value;
  }
  const mean = sum / points.length;
  const spread = Math.sqrt(Math.max(squares / points.length - mean * mean, 0));
  return { mean, spread: Math.max(spread, least) };
}

/**
 * Long lists by the names of the steps that need them. Every square uses the same ones again: with
 * new ones, there would be 45 MB of them for a picture until the browser clears them away.
 */
type Lists = Map<string, Float32Array>;

function listFor(name: string, length: number, lists: Lists): Float32Array {
  const list = lists.get(name) ?? new Float32Array(length);
  lists.set(name, list);
  return list;
}

/** What a net sees on a small picture by itself. */
function lookAt(
  points: Float32Array,
  side: number,
  name: string,
  weights: Weights,
  lists: Lists,
): Float32Array {
  let seen = points;
  let size = side;
  for (let step = 0; weights.has(`${name}.step${step}.weight`); step++) {
    if (step > 0) {
      seen = largestOfFour(seen, size, listFor(`${name}.half${step}`, seen.length / 4, lists));
      size /= 2;
    }
    seen = filtered(seen, size, `${name}.step${step}`, weights, lists);
    if (weights.has(`${name}.again${step}.weight`)) {
      const more = filtered(seen, size, `${name}.again${step}`, weights, lists);
      for (let i = 0; i < seen.length; i++) seen[i]! += more[i]!;
    }
  }
  return positive(linear(seen, `${name}.features`, weights));
}

/** Runs filters of three by three points over a picture that has several layers. */
function filtered(
  layers: Float32Array,
  size: number,
  name: string,
  weights: Weights,
  lists: Lists,
): Float32Array {
  const { shape, data: filter } = weights.get(`${name}.weight`)!;
  const bias = weights.get(`${name}.bias`)!.data;
  const [out, layerCount] = shape as [number, number];
  // With a margin of nothing around every layer
  const wide = size + 2;
  const padded = listFor(`${name}.padded`, layerCount * wide * wide, lists);
  for (let layer = 0; layer < layerCount; layer++) {
    for (let y = 0; y < size; y++) {
      const from = (layer * size + y) * size;
      padded.set(layers.subarray(from, from + size), (layer * wide + y + 1) * wide + 1);
    }
  }
  const result = listFor(name, out * size * size, lists);
  for (let o = 0; o < out; o++) {
    const to = o * size * size;
    result.fill(bias[o]!, to, to + size * size);
    for (let layer = 0; layer < layerCount; layer++) {
      const at = (o * layerCount + layer) * 9;
      // One by one: as lists, there would be seven million of them for a single picture.
      const a = filter[at]!;
      const b = filter[at + 1]!;
      const c = filter[at + 2]!;
      const d = filter[at + 3]!;
      const e = filter[at + 4]!;
      const f = filter[at + 5]!;
      const g = filter[at + 6]!;
      const h = filter[at + 7]!;
      const i = filter[at + 8]!;
      for (let y = 0; y < size; y++) {
        let above = (layer * wide + y) * wide;
        let middle = above + wide;
        let below = middle + wide;
        const end = to + (y + 1) * size;
        for (let point = end - size; point < end; point++) {
          result[point]! +=
            a * padded[above]! +
            b * padded[above + 1]! +
            c * padded[above + 2]! +
            d * padded[middle]! +
            e * padded[middle + 1]! +
            f * padded[middle + 2]! +
            g * padded[below]! +
            h * padded[below + 1]! +
            i * padded[below + 2]!;
          above++;
          middle++;
          below++;
        }
      }
    }
  }
  return positive(result);
}

/** Makes a picture half as wide and high. The largest of four points stays. */
function largestOfFour(layers: Float32Array, size: number, result: Float32Array): Float32Array {
  const count = layers.length / (size * size);
  let to = 0;
  for (let layer = 0; layer < count; layer++) {
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const at = (layer * size + y) * size + x;
        result[to++] = Math.max(
          layers[at]!,
          layers[at + 1]!,
          layers[at + size]!,
          layers[at + size + 1]!,
        );
      }
    }
  }
  return result;
}

/** Lets every square look at all others, and adds to what is known about it what it finds there. */
function together(all: Float32Array, name: string, weights: Weights): Float32Array {
  const size = all.length / 64;
  const heads = 4;
  const part = size / heads;
  const asked = linear(evened(all, `${name}.even`, weights), `${name}.look`, weights);
  const found = new Float32Array(all.length);
  const shares = new Float32Array(64);
  for (let head = 0; head < heads; head++) {
    for (let square = 0; square < 64; square++) {
      const question = square * 3 * size + head * part;
      for (let other = 0; other < 64; other++) {
        const key = other * 3 * size + size + head * part;
        let sum = 0;
        for (let i = 0; i < part; i++) sum += asked[question + i]! * asked[key + i]!;
        shares[other] = sum / Math.sqrt(part);
      }
      toShares(shares);
      const to = square * size + head * part;
      for (let other = 0; other < 64; other++) {
        const value = other * 3 * size + 2 * size + head * part;
        for (let i = 0; i < part; i++) found[to + i]! += shares[other]! * asked[value + i]!;
      }
    }
  }
  const known = sum(all, linear(found, `${name}.found`, weights));
  const thought = positive(
    linear(evened(known, `${name}.evenAgain`, weights), `${name}.think`, weights),
  );
  return sum(known, linear(thought, `${name}.thought`, weights));
}

/** Brings the numbers of every square to the same average and spread. */
function evened(all: Float32Array, name: string, weights: Weights): Float32Array {
  const factor = weights.get(`${name}.weight`)!.data;
  const bias = weights.get(`${name}.bias`)!.data;
  const size = factor.length;
  const result = new Float32Array(all.length);
  for (let from = 0; from < all.length; from += size) {
    let [mean, spread] = [0, 0];
    for (let i = 0; i < size; i++) mean += all[from + i]! / size;
    for (let i = 0; i < size; i++) spread += (all[from + i]! - mean) ** 2 / size;
    const scale = 1 / Math.sqrt(spread + 1e-5);
    for (let i = 0; i < size; i++) {
      result[from + i] = (all[from + i]! - mean) * scale * factor[i]! + bias[i]!;
    }
  }
  return result;
}

/** Every new number is a sum of all old ones, each with its own weight. Works row by row. */
function linear(rows: Float32Array, name: string, weights: Weights): Float32Array {
  const { shape, data } = weights.get(`${name}.weight`)!;
  const bias = weights.get(`${name}.bias`)!.data;
  const [out, size] = shape as [number, number];
  const count = rows.length / size;
  const result = new Float32Array(count * out);
  for (let row = 0; row < count; row++) {
    for (let o = 0; o < out; o++) {
      let sum = bias[o]!;
      for (let i = 0; i < size; i++) sum += data[o * size + i]! * rows[row * size + i]!;
      result[row * out + o] = sum;
    }
  }
  return result;
}

const sum = (a: Float32Array, b: Float32Array) => a.map((value, i) => value + b[i]!);

/** Leaves nothing below zero. Changes the list itself. */
function positive(list: Float32Array): Float32Array {
  for (let i = 0; i < list.length; i++) if (list[i]! < 0) list[i] = 0;
  return list;
}

/** Turns scores into shares of 1. Changes the list itself. */
function toShares(scores: Float32Array) {
  const highest = Math.max(...scores);
  let sum = 0;
  for (let i = 0; i < scores.length; i++) sum += scores[i] = Math.exp(scores[i]! - highest);
  for (let i = 0; i < scores.length; i++) scores[i]! /= sum;
}
