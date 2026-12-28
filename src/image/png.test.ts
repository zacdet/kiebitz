import { deflateSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { part, SIGNATURE } from '../../scripts/png';
import { streamPng } from './png';

/** What the head of a file says about it, apart from its size. */
interface Kind {
  /** 0 is gray, 2 is red, green and blue, 3 means that there is a table. 4 more can be seen through. */
  kind: number;
  bits?: number;
  isInterlaced?: boolean;
}

/** A file with these lines. Each of them begins with the way in which it is written. */
function fileOf(
  lines: number[][],
  width: number,
  { kind, bits = 8, isInterlaced }: Kind,
  ...more: Buffer<ArrayBuffer>[]
) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(lines.length, 4);
  head.set([bits, kind, 0, 0, isInterlaced ? 1 : 0], 8);
  const packed = deflateSync(Buffer.from(lines.flat()));
  return new Blob([
    SIGNATURE,
    part('IHDR', head),
    ...more,
    // Most programs do not write all of it in one piece.
    part('IDAT', packed.subarray(0, 7)),
    part('IDAT', packed.subarray(7)),
    part('IEND', Buffer.alloc(0)),
  ]);
}

/** All points of a file, line by line, or undefined if the browser has to open it. */
async function linesOf(file: Blob): Promise<number[][] | undefined> {
  const lines: number[][] = [];
  const isRead = await streamPng(file, () => (line) => lines.push([...line]));
  return isRead ? lines : undefined;
}

/** The same number for red, green and blue. */
const gray = (...points: number[]) => points.flatMap((point) => [point, point, point]);

test('a line may be written as it is, or as what is different from the points around', async () => {
  const lines = [
    [0, 10, 20, 30],
    // What is left of it
    [1, 40, 10, 20],
    // What is above it
    [2, 1, 2, 3],
    // The middle of both
    [3, 40, 14, 19],
    // Whichever of the two, or the corner between them, is closest to where they lead from there
    [4, 201, 195, 156],
    [4, 0, 55, 1],
  ];
  expect(await linesOf(fileOf(lines, 3, { kind: 0 }))).toEqual([
    gray(10, 20, 30),
    gray(40, 50, 70),
    gray(41, 52, 73),
    gray(60, 70, 90),
    gray(5, 200, 100),
    gray(5, 255, 201),
  ]);
});

test('there are colours, tables of colours and points that one can see through', async () => {
  const colours = fileOf([[4, 1, 2, 3, 4, 5, 6]], 2, { kind: 2 });
  // Each byte belongs to the one three places before it.
  expect(await linesOf(colours)).toEqual([[1, 2, 3, 5, 7, 9]]);

  const table = part('PLTE', Buffer.from([255, 0, 0, 0, 200, 0, 0, 0, 55]));
  const places = [[0, 2, 1, 0]];
  expect(await linesOf(fileOf(places, 3, { kind: 3 }, table))).toEqual([
    [0, 0, 55, 0, 200, 0, 255, 0, 0],
  ]);

  // Behind them, it is white as on most pages. The last colour of this table is as it was.
  const clear = part('tRNS', Buffer.from([0, 51]));
  expect(await linesOf(fileOf(places, 3, { kind: 3 }, table, clear))).toEqual([
    [0, 0, 55, 204, 244, 204, 255, 255, 255],
  ]);
  const seeThrough = [[0, 10, 20, 30, 255, 0, 0, 0, 0, 100, 0, 50, 51]];
  expect(await linesOf(fileOf(seeThrough, 3, { kind: 6 }))).toEqual([
    [10, 20, 30, 255, 255, 255, 224, 204, 214],
  ]);
  expect(await linesOf(fileOf([[0, 100, 51, 7, 255]], 2, { kind: 4 }))).toEqual([gray(224, 7)]);
});

test('whatever it does not know, or cannot read to the end, is left to the browser', async () => {
  const lines = [[0, 10, 20, 30]];
  const whole = Buffer.from(await fileOf(lines, 3, { kind: 0 }).arrayBuffer());
  const oneColour = part('tRNS', Buffer.from([0, 20]));
  const others = {
    'no such file': new Blob(['%PDF-1.7']),
    'nothing at all': new Blob([]),
    'a folder': { arrayBuffer: () => Promise.reject(new Error()) } as unknown as Blob,
    'no points': fileOf([], 3, { kind: 0 }),
    'more bytes for each point': fileOf([[0, 0, 10, 0, 20, 0, 30]], 3, { kind: 0, bits: 16 }),
    'fewer bits for each point': fileOf([[0, 0b01100000]], 3, { kind: 3, bits: 2 }),
    'first every eighth line': fileOf(lines, 3, { kind: 0, isInterlaced: true }),
    'one colour that can be seen through': fileOf(lines, 3, { kind: 0 }, oneColour),
    'the end is missing': new Blob([whole.subarray(0, 50)]),
    'a line is missing': fileOf([...lines, []], 3, { kind: 0 }),
    'something else in between': new Blob([whole.subarray(0, 43), new Uint8Array(40)]),
  };
  for (const [name, file] of Object.entries(others)) {
    expect(await linesOf(file), name).toBeUndefined();
  }
});
