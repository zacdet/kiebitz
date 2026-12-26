import { hash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import type { Pack } from '../src/exercise/puzzle.ts';

/** Writes a pack into a file under content/ and says what is in it now. */
export async function writePack({ puzzles, ...head }: Pack, path: string): Promise<void> {
  // One puzzle per line, so that changes can be read.
  const fields = Object.entries(head).map(([name, value]) => `"${name}": ${JSON.stringify(value)}`);
  const lines = puzzles.map((puzzle) => JSON.stringify(puzzle)).join(',\n');
  const text = `{\n${fields.join(',\n')},\n"puzzles": [\n${lines}\n]\n}\n`;
  const file = new URL(`../content/${path}`, import.meta.url);
  await writeFile(file, text);
  console.log(`${hash('sha256', await readFile(file))}  content/${path}`);
  console.log(`${puzzles.length} puzzles, ${(text.length / 1000).toFixed(0)} kB`);
}
