import { linesOf } from '../progress/file';
import { byTimer, type Rest } from '../progress/rests';
import { readGame, type FileGame } from './pgn';

/** A game begins with lines like [White "MadeUpPawn"], and then come its moves. */
const HEADER = /^\[\w+\s+"/;

/** From this byte up to that one, there is a game. */
interface Place {
  from: number;
  to: number;
}

/**
 * A file with games. There may be many thousands of them. So all that stays in memory is where each
 * one is, and nobody reads it before somebody wants to know more.
 */
export class GameFile {
  private constructor(
    private readonly file: Blob,
    private readonly places: readonly Place[],
  ) {}

  /** Goes through a file once. `rest` says how the page rests while it goes through a large one. */
  static async open(file: Blob, rest: Rest = byTimer): Promise<GameFile> {
    const places: Place[] = [];
    let at = 0;
    let isInHeaders = false;
    // Like this, every character is one byte, whatever language the names are in.
    for await (const lines of linesOf(file, rest, 'latin1')) {
      for (const line of lines) {
        const isHeader = HEADER.test(line);
        if (isHeader && !isInHeaders) {
          const last = places.at(-1);
          if (last) last.to = at;
          places.push({ from: at, to: file.size });
        }
        isInHeaders = isHeader;
        at += line.length + 1;
      }
    }
    const opened = new GameFile(file, places);
    return (await opened.beginsWithOldest()) ? new GameFile(file, places.toReversed()) : opened;
  }

  /** How many games there are in it. */
  get count(): number {
    return this.places.length;
  }

  /** One of the games, counted from 0 and with the latest first, as far as anybody knows. */
  async read(i: number): Promise<FileGame> {
    const { from, to } = this.places[i]!;
    return readGame(await this.file.slice(from, to).text());
  }

  private async beginsWithOldest(): Promise<boolean> {
    if (this.count < 2) return false;
    const [first, last] = await Promise.all([this.read(0), this.read(this.count - 1)]);
    const [begin, end] = [first.source.date, last.source.date];
    return !!begin && !!end && begin < end;
  }
}
