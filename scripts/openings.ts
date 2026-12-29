// Takes over the names of openings, and what they are called in German: `pnpm openings`. The same
// collections always give the same file.
import { readFile, writeFile } from 'node:fs/promises';
import type { OpeningsFile } from '../src/openings/openings';
import { german as list } from './german-openings';
import { germanNames, namedPositions, NAMES, TRANSLATIONS } from './opening-names';
import { readParquet } from './parquet';
import { sourceFile } from './source-file';

const files = await Promise.all(NAMES.map((url) => sourceFile(url)));
const positions = namedPositions(await Promise.all(files.map((file) => readFile(file, 'utf8'))));
const rows = readParquet(await readFile(await sourceFile(TRANSLATIONS)));
const { german, unused } = germanNames(rows, positions.values(), list);

const file: OpeningsFile = {
  sources: [
    {
      name: 'chess-openings',
      url: 'https://github.com/lichess-org/chess-openings',
      license: 'CC0-1.0',
    },
    {
      name: 'chess-openings-translations',
      url: 'https://huggingface.co/datasets/Lichess/chess-openings-translations',
      license: 'CC0-1.0',
    },
  ],
  names: Object.fromEntries(positions),
  translations: { de: german },
};
// One name per line, so that changes can be read.
const text = `${JSON.stringify(file, null, 1).replace(/^ +/gm, '')}\n`;
await writeFile(new URL('../content/openings/openings.json', import.meta.url), text);
const size = `${(text.length / 1000).toFixed(0)} kB`;
console.log(`content/openings/openings.json: ${positions.size} positions, ${size}`);
console.log(`Not used in German: ${unused.join(', ')}`);
