// Chooses the puzzles that come with the app from the open database of Lichess: `pnpm puzzles`.
// The same database always gives the same file.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { areaByThemes, measuredAreas, type Pack } from '../src/exercise/puzzle.ts';
import { choose, steps } from './choose.ts';
import { DATABASE, readDatabase } from './lichess.ts';
import { writePack } from './pack.ts';
import { sourceFile } from './source-file.ts';

/** How many puzzles there are for each step of difficulty in each area. */
const EACH = 30;

const file = await sourceFile(DATABASE);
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

console.table(
  Object.fromEntries(
    measuredAreas.map((name) => {
      const ratings = puzzles
        .filter(({ themes }) => areaByThemes(themes.split(' ')) === name)
        .map(({ rating }) => rating);
      const count = (from: number, to = Infinity) =>
        ratings.filter((rating) => rating >= from && rating < to).length;
      return [name, Object.fromEntries(steps.map((from, i) => [from, count(from, steps[i + 1])]))];
    }),
  ),
);
console.log(`${source.sha256}  ${file.split('/').pop()}`);
await writePack({ source, puzzles }, 'puzzles/lichess.json');
