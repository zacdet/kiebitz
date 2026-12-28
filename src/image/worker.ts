/**
 * Opens a picture and reads it, apart from the page, which goes on meanwhile. A large picture takes
 * up more than 50 MB once it is open, and all of that is gone with this worker.
 */
import type { Answer, Excerpt, Request } from './answer';
import { readWeights } from './net';
import type { Area, Picture } from './picture';
import { readPicture } from './read';

declare const self: DedicatedWorkerGlobalScope;

self.addEventListener('message', ({ data }) => void work(data));

/** The page shows a picture no larger than that, in points of the screen. */
const LARGEST = 1200;

async function work({ file, frame, weights }: Request) {
  let picture: ImageBitmap;
  try {
    // The colours as they are in the file: then it reads the same in every browser.
    picture = await createImageBitmap(file, { colorSpaceConversion: 'none' });
  } catch {
    return tell({ kind: 'noPicture' });
  }
  const { width, height } = picture;
  tell({ kind: 'opened', width, height, excerpt: cutOut(picture, { x: 0, y: 0, width, height }) });
  try {
    const learned = readWeights(await (await fetch(weights)).arrayBuffer());
    const reading = readPicture(pointsOf(picture), learned, frame);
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
    tell({ kind: 'read', reading, excerpt: cutOut(picture, around) });
  } catch {
    tell({ kind: 'notLoaded' });
  }
}

function tell(answer: Answer) {
  const { excerpt } = answer as { excerpt?: Excerpt };
  self.postMessage(answer, excerpt ? [excerpt.points] : []);
}

/** A part of the picture, made smaller if it is larger than a page can show. */
function cutOut(picture: ImageBitmap, wanted: Area): Excerpt {
  const [left, top] = [Math.max(0, Math.floor(wanted.x)), Math.max(0, Math.floor(wanted.y))];
  const right = Math.min(picture.width, Math.ceil(wanted.x + wanted.width));
  const bottom = Math.min(picture.height, Math.ceil(wanted.y + wanted.height));
  const area = { x: left, y: top, width: right - left, height: bottom - top };
  const scale = Math.min(1, LARGEST / Math.max(area.width, area.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(area.width * scale)),
    Math.max(1, Math.round(area.height * scale)),
  );
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    picture,
    ...[area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height],
  );
  return { points: canvas.transferToImageBitmap(), area };
}

/** Its points, of which only a few lines are there at a time. */
function pointsOf(picture: ImageBitmap): Picture {
  const { width, height } = picture;
  let context: OffscreenCanvasRenderingContext2D | undefined;
  const lines = (from: number, count: number) => {
    if (!context || context.canvas.height < count) {
      const canvas = new OffscreenCanvas(width, count);
      context = canvas.getContext('2d', { willReadFrequently: true })!;
    }
    // What one can see through is white, as on most pages.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, count);
    context.drawImage(picture, 0, from, width, count, 0, 0, width, count);
    return context.getImageData(0, 0, width, count).data;
  };
  return { width, height, depth: 4, lines };
}
