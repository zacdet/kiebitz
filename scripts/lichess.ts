// The open puzzle database of Lichess, https://database.lichess.org/#puzzles
import { createReadStream } from 'node:fs';
import { constants, createZstdDecompress } from 'node:zlib';

/** All of it, 311 MB. */
export const DATABASE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';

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
  /** The opening it comes from. Only there if the position is from one of the first 20 moves. */
  openings: string;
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

/**
 * Reads a packed text line by line. If there is only the start of it, the last line is the last whole
 * one.
 */
export async function* unpackedLines(
  file: string,
  isStart = false,
): AsyncGenerator<string, undefined> {
  const packed = createReadStream(file);
  // Usually it is an error if a file ends too early.
  const finishFlush = isStart ? constants.ZSTD_e_flush : constants.ZSTD_e_end;
  const unpacked = createZstdDecompress({ finishFlush }).setEncoding('utf8');
  packed.on('error', (error) => unpacked.destroy(error)).pipe(unpacked);
  let rest = '';
  for await (const text of unpacked) {
    const lines = (rest + text).split('\n');
    rest = lines.pop()!;
    yield* lines;
  }
  if (rest && !isStart) yield rest;
}
