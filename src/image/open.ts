import type { Picture } from './picture';
import { streamPng, type TakeLine } from './png';

/** A picture may have as many points as a large screen. Of a larger one, several become one. */
const MOST = 2560 * 1600;

/** So many lines of a picture that the browser has opened are there at a time. */
const BLOCK = 64;

/**
 * Opens the file of a picture, so that all of its points are there at once and take up little
 * memory. What one can see through is white, as on most pages. If the file is no picture, or one
 * that this browser does not know, there is nothing.
 */
export async function openPicture(file: Blob): Promise<Picture | undefined> {
  let gathered: Gathered | undefined;
  const isRead = await streamPng(file, (width, height) => {
    gathered = gather(width, height);
    return gathered.take;
  });
  return isRead ? gathered!.picture : byBrowser(file);
}

/** The browser knows other kinds as well, but it needs several times as much memory. */
async function byBrowser(file: Blob): Promise<Picture | undefined> {
  let all: ImageBitmap;
  try {
    // The colours as they are in the file: then it reads the same in every browser.
    all = await createImageBitmap(file, { colorSpaceConversion: 'none' });
  } catch {
    return undefined;
  }
  const { width, height } = all;
  const { picture, take } = gather(width, height);
  const context = new OffscreenCanvas(width, BLOCK).getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  const line = new Uint8ClampedArray(3 * width);
  for (let from = 0; from < height; from += BLOCK) {
    context.fillRect(0, 0, width, BLOCK);
    context.drawImage(all, 0, -from);
    const { data } = context.getImageData(0, 0, width, BLOCK);
    for (let at = 0; at < Math.min(BLOCK, height - from) * width * 4; at += 4 * width) {
      for (let i = 0; i < width; i++) {
        line[3 * i] = data[at + 4 * i]!;
        line[3 * i + 1] = data[at + 4 * i + 1]!;
        line[3 * i + 2] = data[at + 4 * i + 2]!;
      }
      take(line);
    }
  }
  all.close();
  return picture;
}

interface Gathered {
  picture: Picture;
  take: TakeLine;
}

/** Puts a picture together from its lines, which come one after the other. */
function gather(width: number, height: number): Gathered {
  /** So many points in a row, and as many rows, become one: the average of all of them. */
  const size = Math.ceil(Math.sqrt((width * height) / MOST));
  const [columns, rows] = [Math.floor(width / size), Math.floor(height / size)];
  const data = new Uint8ClampedArray(3 * columns * rows);
  const sums = new Float64Array(3 * columns);
  let count = 0;
  const take = (line: Uint8ClampedArray) => {
    const first = 3 * columns * Math.floor(count++ / size);
    if (size === 1) return data.set(line, first);
    // If there are some left over, they are at the right and at the bottom.
    if (first === data.length) return;
    for (let i = 0; i < sums.length; i++) {
      const from = 3 * size * Math.floor(i / 3) + (i % 3);
      for (let k = 0; k < size; k++) sums[i]! += line[from + 3 * k]!;
    }
    if (count % size) return;
    for (let i = 0; i < sums.length; i++) data[first + i] = sums[i]! / size ** 2;
    sums.fill(0);
  };
  const lines = (from: number, count: number) =>
    data.subarray(3 * columns * from, 3 * columns * (from + count));
  return { picture: { width: columns, height: rows, depth: 3, lines }, take };
}
