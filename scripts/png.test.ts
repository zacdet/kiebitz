import { expect, test } from 'vitest';
import { readPng, writePng } from './png';

/** A picture whose points have these colours, like 0x336699. */
function picture(width: number, colours: number[]) {
  const data = Uint8ClampedArray.from(
    colours.flatMap((colour) => [colour >> 16, (colour >> 8) & 255, colour & 255, 255]),
  );
  return { width, height: colours.length / width, data };
}

test('a picture with few colours is the same when it is read again', () => {
  const drawn = picture(3, [0x336699, 0xffffff, 0x000000, 0x010203, 0x336699, 0xfefefe]);
  expect(readPng(writePng(drawn))).toMatchObject(drawn);
});

test('of many colours the common ones stay, and the others change a little', () => {
  const common = Array.from({ length: 1000 }, (_, i) => (i % 2 ? 0xf0d9b5 : 0xb58863));
  const rare = Array.from({ length: 1000 }, (_, i) => (i % 250) * 0x10101 + (i >> 8) * 3);
  const drawn = picture(40, [...common, ...rare]);
  const read = readPng(writePng(drawn)).data;
  expect(read.subarray(0, 4000)).toEqual(drawn.data.subarray(0, 4000));
  const changes = read.map((value, i) => Math.abs(value - drawn.data[i]!));
  expect(Math.max(...changes)).toBeGreaterThan(0);
  expect(Math.max(...changes)).toBeLessThanOrEqual(8);
});

test('reads a file from another program, with every way of writing a line', () => {
  // Eight by eight points, written by the tool of macOS for pictures, `sips`
  const file = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAAXNSR0IArs4c6QAAAHhlWElmTU0AKgAAAAgABA' +
      'EaAAUAAAABAAAAPgEbAAUAAAABAAAARgEoAAMAAAABAAIAAIdpAAQAAAABAAAATgAAAAAAAABgAAAAAQAAAGAA' +
      'AAABAAOgAQADAAAAAQABAACgAgAEAAAAAQAAAAigAwAEAAAAAQAAAAgAAAAASVajogAAAAlwSFlzAAAOxAAADs' +
      'QBlSsOGwAAAGtJREFUCB11TTEKhVAMS3wOf3NwcxIcPPjHQfE+osdQcfPV5oG4aEpomzQU+ADL4le9IUsBPgAJ' +
      'Mbjkg9cNCTLG4d91fTwNjIhAZhaVD3JTSF3ZtIF529RGztNy7NuKnTSamxZ0fzM90+rDBXFsGjJXoAcWAAAAAE' +
      'lFTkSuQmCC',
    'base64',
  );
  const points = [
    '000000 000000 000000 000000 000000 000000 000000 000000',
    '130f08 2d2922 47433c 615d56 7b7770 95918a afaba4 c9c5be',
    '130f08 2d2923 48443d 625e57 7c7871 96918b b0aba4 cac6be',
    '0a0805 1b1815 312f29 494640 625f58 7c7872 97928b b1ada4',
    'b1aea5 0b0806 1c1816 323029 4a4540 636058 7c7772 97938c',
    '585853 31312d 262422 2d2b25 3c3832 504c45 67625b 7f7a74',
    '7f7b73 575954 30302e 262421 2e2b26 3d3931 514b45 67635a',
    '403d3a 4c4c47 3f3f3b 32322f 302e2b 36342f 44403a 55514b',
  ].flatMap((line) => line.split(' ').map((colour) => parseInt(colour, 16)));
  expect(readPng(file)).toMatchObject(picture(8, points));
});
