// Chooses the puzzles that come with the app from the open database of Lichess: `pnpm puzzles`.
// The same database always gives the same file.
import { createHash, hash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { area, measuredAreas, type Pack } from '../src/exercise/puzzle.ts';
import { choose, steps } from './choose.ts';
import { databaseFile, readDatabase } from './lichess.ts';

/** How many puzzles there are for each step of difficulty in each area. */
const EACH = 30;

const file = await databaseFile();
const checksum = createHash('sha256');
await pipeline(createReadStream(file), checksum);
const source: Pack['source'] = {
  name: 'Lichess puzzle database',
  url: 'https://database.lichess.org/#puzzles',
  license: 'CC0-1.0',
  sha256: checksum.digest('hex'),
};

const rows = await choose(readDatabase(file), EACH);
const puzzles: Pack['puzzles'] = rows.map(({ id, fen, moves, rating, deviation, themes }) => ({
  id,
  fen,
  moves,
  rating,
  deviation,
  themes,
}));

// One puzzle per line, so that changes can be read.
const lines = puzzles.map((puzzle) => JSON.stringify(puzzle)).join(',\n');
const text = `{\n"source": ${JSON.stringify(source)},\n"puzzles": [\n${lines}\n]\n}\n`;
await writeFile(new URL('../content/puzzles/lichess.json', import.meta.url), text);

console.table(
  Object.fromEntries(
    measuredAreas.map((name) => {
      const ratings = puzzles
        .filter(({ themes }) => area({ themes: themes.split(' ') }) === name)
        .map(({ rating }) => rating);
      const count = (from: number, to = Infinity) =>
        ratings.filter((rating) => rating >= from && rating < to).length;
      return [name, Object.fromEntries(steps.map((from, i) => [from, count(from, steps[i + 1])]))];
    }),
  ),
);
console.log(`${source.sha256}  ${file.split('/').pop()}`);
console.log(`${hash('sha256', text)}  content/puzzles/lichess.json`);
console.log(`${puzzles.length} puzzles, ${(text.length / 1000).toFixed(0)} kB`);
