/** Reads and writes PNG files, so that tests get the points of a picture without a browser. */
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import type { Picture } from '../src/image/picture';

/** A picture with all its points in one list: red, green, blue and how opaque it is. */
export interface WholePicture extends Picture {
  data: Uint8ClampedArray;
}

/** Every file begins with these bytes. */
export const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
/** So many colours fit into the table of a file. */
const TABLE = 256;

/** Reads a file as `writePng` or Playwright writes it. */
export function readPng(file: Buffer): WholePicture {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error('Not a PNG file');
  const parts = new Map<string, Buffer[]>();
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    const name = file.toString('latin1', at + 4, at + 8);
    parts.set(name, [...(parts.get(name) ?? []), file.subarray(at + 8, at + 8 + length)]);
    at += length + 12;
  }
  const head = parts.get('IHDR')![0]!;
  const [width, height] = [head.readUInt32BE(0), head.readUInt32BE(4)];
  // Three bytes for a colour, or one that says where in the table it is.
  const [bits, kind] = [head[8], head[9]];
  if (bits !== 8 || (kind !== 2 && kind !== 3)) throw new Error('A PNG file of another kind');
  const step = kind === 2 ? 3 : 1;
  const plain = unfiltered(inflateSync(Buffer.concat(parts.get('IDAT')!)), width * step, step);
  const table = parts.get('PLTE')?.[0];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) {
    const colours = table ?? plain;
    const from = table ? plain[i]! * 3 : i * 3;
    data[i * 4] = colours[from]!;
    data[i * 4 + 1] = colours[from + 1]!;
    data[i * 4 + 2] = colours[from + 2]!;
  }
  const lines = (from: number, count: number) =>
    data.subarray(from * width * 4, (from + count) * width * 4);
  return { width, height, depth: 4, data, lines };
}

/** Every line begins with how its bytes are written: as the difference to those left and above. */
function unfiltered(packed: Buffer, line: number, step: number): Buffer {
  const height = packed.length / (line + 1);
  const plain = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const filter = packed[y * (line + 1)]!;
    for (let x = 0; x < line; x++) {
      const at = y * line + x;
      const left = x >= step ? plain[at - step]! : 0;
      const above = y > 0 ? plain[at - line]! : 0;
      const corner = x >= step && y > 0 ? plain[at - line - step]! : 0;
      let expected = 0;
      if (filter === 1) expected = left;
      else if (filter === 2) expected = above;
      else if (filter === 3) expected = (left + above) >> 1;
      else if (filter === 4) {
        const toLeft = Math.abs(above - corner);
        const toAbove = Math.abs(left - corner);
        const toCorner = Math.abs(left + above - 2 * corner);
        if (toLeft <= toAbove && toLeft <= toCorner) expected = left;
        else expected = toAbove <= toCorner ? above : corner;
      }
      plain[at] = packed[at + y + 1]! + expected;
    }
  }
  return plain;
}

/**
 * Writes a picture with at most 256 colours, which makes the file about four times smaller. The
 * most common ones stay as they are. Of the others, which are mostly at the edges of letters and
 * pieces, some become the same.
 */
export function writePng({
  width,
  height,
  data,
}: Pick<WholePicture, 'width' | 'height' | 'data'>): Buffer<ArrayBuffer> {
  const counts = new Map<number, number>();
  const colourAt = (i: number) => (data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!;
  for (let i = 0; i < data.length; i += 4) {
    counts.set(colourAt(i), (counts.get(colourAt(i)) ?? 0) + 1);
  }
  const common = [...counts].sort((a, b) => b[1] - a[1]).map(([colour]) => colour);
  let places: Map<number, number> | undefined;
  let table: number[] = [];
  for (let distance = 0; !places; distance++) {
    table = [];
    places = new Map();
    for (const colour of common) {
      let place = table.findIndex((other) => apart(other, colour) <= distance);
      if (place < 0) place = table.push(colour) - 1;
      places.set(colour, place);
      if (table.length > TABLE) {
        places = undefined;
        break;
      }
    }
  }
  const lines = Buffer.alloc((width + 1) * height);
  for (let i = 0; i < width * height; i++) {
    lines[i + Math.floor(i / width) + 1] = places.get(colourAt(i * 4))!;
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 3, 0, 0, 0], 8);
  return Buffer.concat([
    SIGNATURE,
    part('IHDR', head),
    part('PLTE', Buffer.from(table.flatMap(channels))),
    part('IDAT', deflateSync(lines, { level: 9, memLevel: 9 })),
    part('IEND', Buffer.alloc(0)),
  ]);
}

const channels = (colour: number) => [colour >> 16, (colour >> 8) & 255, colour & 255];

/** How far two colours are apart where they differ most. */
const apart = (a: number, b: number) =>
  Math.max(
    Math.abs((a >> 16) - (b >> 16)),
    Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)),
    Math.abs((a & 255) - (b & 255)),
  );

/** A part of a file: how long it is, its name, what is in it, and a number to check that. */
export function part(name: string, bytes: Buffer): Buffer<ArrayBuffer> {
  const named = Buffer.concat([Buffer.from(name, 'latin1'), bytes]);
  const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(bytes.length);
  check.writeUInt32BE(crc32(named));
  return Buffer.concat([length, named, check]);
}
