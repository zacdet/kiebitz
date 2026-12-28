/**
 * Opens a picture and reads it, apart from the page, which goes on meanwhile. Whatever memory that
 * takes is gone with this worker.
 */
import type { Answer, Excerpt, Request } from './answer';
import { readWeights } from './net';
import { openPicture } from './open';
import { sample, type Area, type Picture } from './picture';
import { readPicture } from './read';

declare const self: DedicatedWorkerGlobalScope;

self.addEventListener('message', ({ data }) => void work(data));

/** The page shows a picture no larger than that, in points of the screen. */
const LARGEST = 800;

async function work({ file, frame, weights }: Request) {
  try {
    const picture = await openPicture(file);
    if (!picture) return tell({ kind: 'noPicture' });
    const { width, height } = picture;
    tell({ kind: 'opened', excerpt: await cutOut(picture, { x: 0, y: 0, width, height }) });
    const learned = readWeights(await (await fetch(weights)).arrayBuffer());
    const reading = readPicture(picture, learned, frame);
    if (reading.kind !== 'board') return tell({ kind: 'read', reading });
    const { board } = reading;
    // As much around the board as one has to see to find it again on the picture
    const margin = board.width / 16;
    const around = {
      x: board.x - margin,
      y: board.y - margin,
      width: board.width + 2 * margin,
      height: board.height + 2 * margin,
    };
    tell({ kind: 'read', reading, excerpt: await cutOut(picture, around) });
  } catch {
    tell({ kind: 'notLoaded' });
  }
}

const tell = (answer: Answer) => self.postMessage(answer);

/** A part of the picture, made smaller if it is larger than a page can show. */
async function cutOut(picture: Picture, wanted: Area): Promise<Excerpt> {
  const [left, top] = [Math.max(0, Math.floor(wanted.x)), Math.max(0, Math.floor(wanted.y))];
  const right = Math.min(picture.width, Math.ceil(wanted.x + wanted.width));
  const bottom = Math.min(picture.height, Math.ceil(wanted.y + wanted.height));
  const area = { x: left, y: top, width: right - left, height: bottom - top };
  const scale = Math.min(1, LARGEST / Math.max(area.width, area.height));
  const points = new ImageData(
    Math.max(1, Math.round(area.width * scale)),
    Math.max(1, Math.round(area.height * scale)),
  );
  const { data } = sample(picture, area, points.width, points.height);
  for (let from = 0, to = 0; from < data.length; from += 3, to += 4) {
    points.data[to] = data[from]!;
    points.data[to + 1] = data[from + 1]!;
    points.data[to + 2] = data[from + 2]!;
    points.data[to + 3] = 255;
  }
  const canvas = new OffscreenCanvas(points.width, points.height);
  canvas.getContext('2d')!.putImageData(points, 0, 0);
  const address = new FileReaderSync().readAsDataURL(await canvas.convertToBlob());
  return { address, area };
}
