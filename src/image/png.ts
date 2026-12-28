/**
 * Reads PNG files, line by line. Nearly every screenshot is one. A browser unpacks all of it at
 * once, and WebKit even keeps several copies for a moment: 450 MB for one of a very large screen.
 */

/** Every PNG file begins with these bytes. */
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** So many bytes there are for a point, by the number for how a file writes its colours. */
const STEPS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** So much of a file is read at a time. With a photo behind the board, it may have 30 MB. */
const PIECE = 2 ** 18;

/** So much of that is unpacked at a time. All of one colour, it becomes a thousand times as much. */
const PACKED = 2 ** 12;

/** Gets one line after the other, with red, green and blue for every point, in the same list. */
export type TakeLine = (line: Uint8ClampedArray) => void;

/**
 * Says how large the picture is, and hands over its lines from the top to the bottom. If it returns
 * false, something is wrong with the file, or it is of a kind that only a browser can open.
 */
export async function streamPng(
  file: Blob,
  begin: (width: number, height: number) => TakeLine,
): Promise<boolean> {
  try {
    const pieces = new Pieces(file);
    const signature = await pieces.exactly(SIGNATURE.length);
    if (SIGNATURE.some((byte, i) => signature[i] !== byte)) return false;
    // Before the points, there is all that one has to know about them.
    const parts = new Map<string, Uint8Array<ArrayBuffer>>();
    let part = await pieces.part();
    for (; part.name !== 'IDAT'; part = await pieces.part()) {
      parts.set(part.name, await pieces.exactly(part.length));
      await pieces.exactly(CHECK);
    }
    const head = parts.get('IHDR')!;
    const view = new DataView(head.buffer);
    const [width, height] = [view.getUint32(0), view.getUint32(4)];
    const [bits, kind, , , isInterlaced] = head.subarray(8);
    const step = STEPS[kind!];
    const opaque = parts.get('tRNS');
    // Without a table, this names a colour that one can see through.
    if (bits !== 8 || !step || isInterlaced || (opaque && kind !== 3)) return false;
    const take = begin(width, height);
    const paint = painter(step, parts.get('PLTE'), opaque);
    const points = new Uint8ClampedArray(3 * width);
    let line = new Uint8Array(step * width);
    let above = new Uint8Array(step * width);
    let filled = 0;
    let filter: number | undefined;
    let count = 0;
    for await (const bytes of unpacked(packed(pieces, part))) {
      for (let at = 0; at < bytes.length && count < height;) {
        // Every line begins with how it is written.
        filter ??= bytes[at++]!;
        const more = bytes.subarray(at, at + line.length - filled);
        line.set(more, filled);
        at += more.length;
        filled += more.length;
        if (filled < line.length) break;
        undo(filter, line, above, step);
        paint(line, points);
        take(points);
        [line, above] = [above, line];
        [filled, filter] = [0, undefined];
        count++;
      }
    }
    return width > 0 && height > 0 && count === height;
  } catch {
    // Whatever it is, the browser may still know what to do with it.
    return false;
  }
}

/** After every part of a file, there are so many bytes to check it. */
const CHECK = 4;

/** The beginning of a part of a file. */
interface Part {
  name: string;
  length: number;
}

/** Reads a file from the beginning to the end. */
class Pieces {
  private piece = new Uint8Array();
  private before = new Uint8Array();
  private end = 0;

  constructor(private readonly file: Blob) {}

  /** The next bytes, at least one and at most so many. */
  async some(most: number): Promise<Uint8Array<ArrayBuffer>> {
    if (!this.piece.length) {
      // The end of this one may still wait to be unpacked, but nothing of the one before does.
      free(this.before);
      this.before = this.piece;
      const next = this.file.slice(this.end, this.end + PIECE);
      this.piece = new Uint8Array(await next.arrayBuffer());
      this.end += PIECE;
      if (!this.piece.length) throw new Error('The file ends too early');
    }
    const bytes = this.piece.subarray(0, most);
    this.piece = this.piece.subarray(bytes.length);
    return bytes;
  }

  async exactly(count: number): Promise<Uint8Array<ArrayBuffer>> {
    const bytes = new Uint8Array(count);
    for (let at = 0; at < count;) {
      const some = await this.some(count - at);
      bytes.set(some, at);
      at += some.length;
    }
    return bytes;
  }

  async part(): Promise<Part> {
    const head = await this.exactly(8);
    const length = new DataView(head.buffer).getUint32(0);
    return { name: String.fromCharCode(...head.subarray(4)), length };
  }
}

/** What is in this part and in all of the same kind after it, a little at a time. */
async function* packed(pieces: Pieces, first: Part) {
  for (let part = first; part.name === first.name; part = await pieces.part()) {
    for (let left = part.length; left > 0;) {
      const some = await pieces.some(Math.min(left, PACKED));
      left -= some.length;
      yield some;
    }
    await pieces.exactly(CHECK);
  }
}

async function* unpacked(bytes: AsyncGenerator<Uint8Array<ArrayBuffer>>) {
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(stream) {
      const { done, value } = await bytes.next();
      if (done) stream.close();
      else stream.enqueue(value);
    },
  });
  const reader = source.pipeThrough(new DecompressionStream('deflate')).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
    free(value);
  }
}

/**
 * Whatever has been read or unpacked is of no use any more after that. All of it together is larger
 * than the picture, and WebKit would keep most of it for a while.
 */
function free({ buffer }: Uint8Array<ArrayBuffer>) {
  // Firefox only knows that from version 122 on.
  buffer.transfer?.(0);
}

/**
 * Turns a line of the file into red, green and blue. What one can see through is white, as on most
 * pages. With one byte for a point, it is a place in a table, or how bright the point is.
 */
function painter(step: number, table?: Uint8Array, opaque?: Uint8Array) {
  const known = new Uint8ClampedArray(3 * 256);
  for (let i = 0; i < 256; i++) {
    const share = (opaque?.[i] ?? 255) / 255;
    for (let k = 0; k < 3; k++) {
      known[3 * i + k] = share * (table ? table[3 * i + k]! : i) + 255 * (1 - share);
    }
  }
  return (line: Uint8Array, points: Uint8ClampedArray) => {
    if (step === 3) return points.set(line);
    for (let at = 0, to = 0; at < line.length; at += step, to += 3) {
      if (step === 1) {
        const from = 3 * line[at]!;
        points[to] = known[from]!;
        points[to + 1] = known[from + 1]!;
        points[to + 2] = known[from + 2]!;
        continue;
      }
      const share = line[at + step - 1]! / 255;
      const white = 255 * (1 - share);
      const next = step === 4 ? 1 : 0;
      points[to] = share * line[at]! + white;
      points[to + 1] = share * line[at + next]! + white;
      points[to + 2] = share * line[at + 2 * next]! + white;
    }
  };
}

/** A line only says how it is different from what is left of it, above it, or in between. */
function undo(filter: number, line: Uint8Array, above: Uint8Array, step: number) {
  for (let i = 0; i < line.length; i++) {
    const left = i < step ? 0 : line[i - step]!;
    const up = above[i]!;
    if (filter === 1) line[i]! += left;
    else if (filter === 2) line[i]! += up;
    else if (filter === 3) line[i]! += (left + up) >> 1;
    else if (filter === 4) line[i]! += closest(left, up, i < step ? 0 : above[i - step]!);
  }
}

/** Whichever of the three is closest to where the other two lead to from the corner. */
function closest(left: number, up: number, corner: number): number {
  const toLeft = Math.abs(up - corner);
  const toUp = Math.abs(left - corner);
  const toCorner = Math.abs(left + up - 2 * corner);
  if (toLeft <= toUp && toLeft <= toCorner) return left;
  return toUp <= toCorner ? up : corner;
}
