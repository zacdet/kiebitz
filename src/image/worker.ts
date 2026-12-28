/**
 * Opens a picture and finds the board on it, or reads such a board, apart from the page, which goes
 * on meanwhile. Whatever memory that takes is gone with this worker.
 */
import type { Answer, Excerpt, Find, Read, Request, Unread } from './answer';
import { readWeights } from './net';
import { openPicture } from './open';
import { sampleRows, type Area, type Picture } from './picture';
import { findBoard, readBoard } from './read';

declare const self: DedicatedWorkerGlobalScope;

self.addEventListener('message', ({ data }: MessageEvent<Request>) => {
  const work = data.kind === 'find' ? find(data) : read(data);
  work.catch(() => tell({ kind: 'notLoaded' }));
});

const tell = (answer: Answer | Unread, ...moved: Transferable[]) => self.postMessage(answer, moved);

/** The page shows a picture no larger than that, in points of the screen. */
const LARGEST = 800;

async function find({ file, frame }: Find): Promise<void> {
  const picture = await openPicture(file);
  if (!picture) return tell({ kind: 'noPicture' });
  const { width, height } = picture;
  tell({ kind: 'opened', excerpt: await cutOut(picture, { x: 0, y: 0, width, height }) });
  const found = findBoard(picture, frame);
  if (found.kind !== 'one') return tell({ kind: 'read', reading: found });
  const { board, points } = found;
  // As much around the board as one has to see to find it again on the picture
  const margin = board.width / 16;
  const around = {
    x: board.x - margin,
    y: board.y - margin,
    width: board.width + 2 * margin,
    height: board.height + 2 * margin,
  };
  const excerpt = await cutOut(picture, around);
  tell({ kind: 'unread', board: found, excerpt }, points.buffer);
}

async function read({ board, weights }: Read): Promise<void> {
  const learned = readWeights(await (await fetch(weights)).arrayBuffer());
  tell({ kind: 'read', reading: readBoard(board, learned) });
}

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
  let to = 0;
  sampleRows(picture, area, points.width, points.height, (row) => {
    for (let from = 0; from < row.length;) {
      points.data[to++] = row[from++]!;
      points.data[to++] = row[from++]!;
      points.data[to++] = row[from++]!;
      points.data[to++] = 255;
    }
  });
  const canvas = new OffscreenCanvas(points.width, points.height);
  canvas.getContext('2d')!.putImageData(points, 0, 0);
  const address = new FileReaderSync().readAsDataURL(await canvas.convertToBlob());
  return { address, area };
}
