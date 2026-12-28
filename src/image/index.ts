import type { Answer, Request, Unread } from './answer';
import type { Area } from './picture';
import weights from './recogniser.bin?url';

export type { Answer, Excerpt } from './answer';
export type { Area } from './picture';
export type { Reading } from './read';

/**
 * Reads the position on a picture. Nothing of that leaves the device, and nothing is kept: the
 * recogniser is loaded for this one picture, and all its memory is free again once it is done.
 */
export function readFile(
  file: Blob,
  frame: Area | undefined,
  signal: AbortSignal,
  tell: (answer: Answer) => void,
): void {
  ask({ kind: 'find', file, frame }, signal, (answer) => {
    if (answer.kind !== 'unread') return tell(answer);
    // To open a picture takes much memory, and so does the net. As each of them has a worker of its
    // own, the first one has given back all of it before the second one needs any.
    const { board, excerpt } = answer;
    const learned = new URL(weights, location.href).href;
    ask({ kind: 'read', board, weights: learned }, signal, (read) => {
      if (read.kind === 'read') tell({ ...read, excerpt });
      else if (read.kind === 'notLoaded') tell(read);
    });
  });
}

/** Starts a worker for that. It ends with its last answer. */
function ask(request: Request, signal: AbortSignal, tell: (answer: Answer | Unread) => void): void {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const stop = () => worker.terminate();
  signal.addEventListener('abort', stop);
  worker.addEventListener('message', ({ data }: MessageEvent<Answer | Unread>) => {
    if (data.kind !== 'opened') stop();
    if (!signal.aborted) tell(data);
  });
  worker.addEventListener('error', (event) => {
    // The page says so. There is nothing else to report.
    event.preventDefault();
    stop();
    if (!signal.aborted) tell({ kind: 'notLoaded' });
  });
  worker.postMessage(request, request.kind === 'read' ? [request.board.points.buffer] : []);
}
