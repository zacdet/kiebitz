import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';

/**
 * Where a file that puzzles are chosen from lies on this computer: outside the repository. It is
 * downloaded only if it is not there yet.
 */
export async function sourceFile(
  url: string,
  folder = join(homedir(), '.cache', 'freibauer'),
): Promise<string> {
  const file = join(folder, basename(new URL(url).pathname));
  if (existsSync(file)) return file;
  await mkdir(folder, { recursive: true });
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`);
  // It gets its name once it is complete, so that half a file is never taken for the whole.
  await pipeline(response.body, createWriteStream(`${file}.part`));
  await rename(`${file}.part`, file);
  return file;
}
