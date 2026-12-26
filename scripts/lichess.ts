// The open puzzle database of Lichess, https://database.lichess.org/#puzzles
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createZstdDecompress } from 'node:zlib';

const DATABASE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';

/** One puzzle as the database has it. Lists are one text, separated by blanks. */
export interface Row {
  id: string;
  /** The position before the opponent's move. */
  fen: string;
  /** The opponent's move, then the solution. */
  moves: string;
  rating: number;
  deviation: number;
  /** The votes of the players, from -100 to 100. */
  popularity: number;
  /** How often it was played. */
  plays: number;
  themes: string;
  openings: string;
}

/**
 * Where the database lies on this computer: outside the repository, 311 MB. It is downloaded only
 * if it is not there yet.
 */
export async function databaseFile(
  url = DATABASE,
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

/** Reads the database row by row. Unpacked it would take more than a gigabyte. */
export async function* readDatabase(file: string): AsyncGenerator<Row> {
  const lines = unpackedLines(file);
  const columns = ((await lines.next()).value ?? '').split(',');
  const column = (name: string) => {
    const index = columns.indexOf(name);
    if (index < 0) throw new Error(`The database has no column ${name}`);
    return index;
  };
  const [id, fen, moves] = [column('PuzzleId'), column('FEN'), column('Moves')];
  const [rating, deviation] = [column('Rating'), column('RatingDeviation')];
  const [popularity, plays] = [column('Popularity'), column('NbPlays')];
  const [themes, openings] = [column('Themes'), column('OpeningTags')];

  for await (const line of lines) {
    // No field contains a comma, so there are no quotes to deal with.
    const fields = line.split(',');
    const number = (index: number) => {
      const value = fields[index]!;
      if (!/^-?\d+$/.test(value)) throw new Error(`Not a number, "${value}" in: ${line}`);
      return Number(value);
    };
    if (fields.length !== columns.length) throw new Error(`Not a row of the database: ${line}`);
    yield {
      id: fields[id]!,
      fen: fields[fen]!,
      moves: fields[moves]!,
      rating: number(rating),
      deviation: number(deviation),
      popularity: number(popularity),
      plays: number(plays),
      themes: fields[themes]!,
      openings: fields[openings]!,
    };
  }
}

async function* unpackedLines(file: string): AsyncGenerator<string, undefined> {
  const packed = createReadStream(file);
  const unpacked = createZstdDecompress().setEncoding('utf8');
  packed.on('error', (error) => unpacked.destroy(error)).pipe(unpacked);
  let rest = '';
  for await (const text of unpacked) {
    const lines = (rest + text).split('\n');
    rest = lines.pop()!;
    yield* lines;
  }
  if (rest) yield rest;
}
