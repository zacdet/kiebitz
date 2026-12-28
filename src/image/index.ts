import type { Answer, Request } from './answer';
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
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const stop = () => worker.terminate();
  signal.addEventListener('abort', stop);
  worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
    if (data.kind !== 'opened') stop();
    if (!signal.aborted) tell(data);
  });
  worker.addEventListener('error', (event) => {
    // The page says so. There is nothing else to report.
    event.preventDefault();
    stop();
    if (!signal.aborted) tell({ kind: 'notLoaded' });
  });
  const request: Request = { file, frame, weights: new URL(weights, location.href).href };
  worker.postMessage(request);
}
