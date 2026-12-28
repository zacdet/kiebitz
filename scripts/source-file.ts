import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const cache = join(homedir(), '.cache', 'freibauer');

/**
 * Where a file that puzzles are chosen from lies on this computer: outside the repository, under
 * the path of its address. So another version is another file, if its address says which one it is.
 * It is downloaded only if it is not there yet.
 */
export const sourceFile = (url: string, folder = cache): Promise<string> =>
  download(url, join(folder, new URL(url).pathname));

/** The same for a file that is far too large: only so many bytes from its start. */
export const startOfFile = (url: string, bytes: number, folder = cache): Promise<string> =>
  download(url, join(folder, `${new URL(url).pathname}.${bytes}`), bytes);

async function download(url: string, file: string, bytes?: number): Promise<string> {
  if (existsSync(file)) return file;
  const response = await fetch(url, bytes ? { headers: { range: `bytes=0-${bytes - 1}` } } : {});
  // Whoever does not know what a part is sends everything.
  const isRight = bytes ? response.status === 206 : response.ok;
  if (!isRight || !response.body) throw new Error(`${url} answered ${response.status}`);
  await mkdir(dirname(file), { recursive: true });
  // It gets its name once it is complete, so that half a file is never taken for the whole.
  await pipeline(response.body, createWriteStream(`${file}.part`));
  await rename(`${file}.part`, file);
  return file;
}
