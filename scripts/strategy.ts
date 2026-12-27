// Takes over the puzzles on strategy from a collection that strong players have graded:
// `pnpm strategy`. The same collection always gives the same file.
import { hash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { COLLECTION, strategyPuzzles } from './neilgd.ts';
import { writePacks } from './pack.ts';
import { sourceFile } from './source-file.ts';

const file = await sourceFile(COLLECTION);
const csv = await readFile(file, 'utf8');
const sha256 = hash('sha256', csv);
console.log(`${sha256}  ${file.split('/').pop()}`);
await writePacks(
  'strategy',
  new Map([
    [
      'strategy',
      {
        source: {
          name: 'chess-position-analysis-results',
          url: 'https://github.com/neilgd/chess-position-analysis-results',
          license: 'MIT',
          sha256,
        },
        area: 'strategy',
        puzzles: strategyPuzzles(csv),
      },
    ],
  ]),
);
