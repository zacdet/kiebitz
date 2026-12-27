// Chooses the puzzles that come with the app from the open database of Lichess: `pnpm puzzles`.
// The same database always gives the same files.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { Pack } from '../src/exercise/puzzle.ts';
import { belongsTo, exercises } from '../src/practice/exercises.ts';
import { choose, inPacks, themesOf } from './choose.ts';
import { DATABASE, readDatabase } from './lichess.ts';
import { shippedIn, writePacks } from './pack.ts';
import { sourceFile } from './source-file.ts';

const FOLDER = 'puzzles';

const file = await sourceFile(DATABASE);
const checksum = createHash('sha256');
await pipeline(createReadStream(file), checksum);
const source: Pack['source'] = {
  name: 'Lichess puzzle database',
  url: 'https://database.lichess.org/#puzzles',
  license: 'CC0-1.0',
  sha256: checksum.digest('hex'),
};

// A round has ten puzzles. So whoever practises a theme gets ten rounds that suit them, and the
// areas last for more than a hundred mixed rounds at the same strength.
const rows = await choose(readDatabase(file), await shippedIn(FOLDER), {
  exercise: 100,
  area: 400,
});

const packs = new Map(
  inPacks(rows).map(({ area, from, rows }): [string, Pack] => [
    `${area}-${String(from).padStart(4, '0')}`,
    {
      source,
      area,
      puzzles: rows.map(({ id, fen, moves, rating, deviation, ...row }) => {
        return { id, fen, moves, rating, deviation, themes: themesOf(row).join(' ') };
      }),
    },
  ]),
);

/** How many puzzles there are for each exercise, by difficulty. */
const steps = Array.from({ length: 11 }, (_, i) => (i === 0 ? 0 : 600 + 200 * i));
const puzzles = [...packs.values()].flatMap(({ area, puzzles }) =>
  puzzles.map(({ rating, themes }) => ({ area, rating, themes: themes.split(' ') })),
);
console.table(
  Object.fromEntries(
    exercises
      .filter(({ area }) => area !== 'strategy')
      .map((exercise) => {
        const ratings = puzzles
          .filter((puzzle) => belongsTo(exercise, puzzle))
          .map(({ rating }) => rating);
        const count = (from: number, to = Infinity) =>
          ratings.filter((rating) => rating >= from && rating < to).length;
        const row = steps.map((from, i) => [`from ${from}`, count(from, steps[i + 1])]);
        return [exercise.key, Object.fromEntries([...row, ['all', ratings.length]])];
      }),
  ),
);
console.log(`${source.sha256}  ${file.split('/').pop()}`);
await writePacks(FOLDER, packs);
