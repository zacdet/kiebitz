import { existsSync } from 'node:fs';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { Pack } from '../src/exercise/puzzle.ts';

/** Where a file lies that belongs to a folder under content/. */
const inContent = (folder: string, name = '') =>
  new URL(`../content/${folder}/${name}`, import.meta.url);

/** The ids of all puzzles that were ever in the packs of a folder. */
export async function shippedIn(folder: string): Promise<Set<string>> {
  const list = inContent(folder, 'shipped.txt');
  if (!existsSync(list)) return new Set();
  return new Set((await readFile(list, 'utf8')).trimEnd().split('\n'));
}

/** Writes packs into a folder in place of those that are there, and says what is in it now. */
export async function writePacks(folder: string, packs: ReadonlyMap<string, Pack>): Promise<void> {
  const ids = new Set([...packs.values()].flatMap(({ puzzles }) => puzzles.map(({ id }) => id)));
  const shipped = await shippedIn(folder);
  // What went wrong comes again days later, so no puzzle may be taken away from the players.
  const missing = [...shipped].filter((id) => !ids.has(id));
  if (missing.length > 0) throw new Error(`These puzzles would be missing: ${missing.join(' ')}`);

  for (const name of await readdir(inContent(folder))) {
    if (name.endsWith('.json')) await rm(inContent(folder, name));
  }
  for (const [name, pack] of packs) {
    const text = textOf(pack);
    await writeFile(inContent(folder, `${name}.json`), text);
    const size = `${(text.length / 1000).toFixed(0)} kB`;
    console.log(`content/${folder}/${name}.json: ${pack.puzzles.length} puzzles, ${size}`);
  }
  await writeFile(inContent(folder, 'shipped.txt'), `${[...ids].sort().join('\n')}\n`);
  console.log(`${ids.size} puzzles, ${ids.size - shipped.size} of them new`);
}

/** One puzzle per line, so that changes can be read. */
function textOf({ puzzles, ...head }: Pack): string {
  const fields = Object.entries(head).map(([name, value]) => `"${name}": ${JSON.stringify(value)}`);
  const lines = puzzles.map((puzzle) => JSON.stringify(puzzle)).join(',\n');
  return `{\n${fields.join(',\n')},\n"puzzles": [\n${lines}\n]\n}\n`;
}
