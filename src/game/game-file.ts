import { linesOf } from '../progress/file';
import { byTimer, Rests, type Rest } from '../progress/rests';
import { Turns } from '../progress/turns';
import { readGame, takeApart, type FileGame } from './pgn';

/** What there is to see of a game before somebody opens it. Nobody has tried out its moves by then. */
export type Listed = Pick<FileGame, 'source' | 'result' | 'failed'>;

/** Whoever looks for the moves in a text leaves about so many bytes behind for each of them. */
const PER_MOVE = 1000;

/**
 * A game begins with lines like [White "MadeUpPawn"], its tags, and then come its moves. Before the
 * first one, there may be three bytes that say that the file is UTF-8.
 */
const TAG = /^(?:\xef\xbb\xbf)?\[\w+\s+"/;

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
  /** What the list says about those that it has come past. */
  private readonly listed: Listed[] = [];
  private readonly turns = new Turns();
  private readonly rests: Rests;

  private constructor(
    private readonly file: Blob,
    private readonly places: readonly Place[],
    rest: Rest,
  ) {
    this.rests = new Rests(rest);
  }

  /** Goes through a file once. `rest` says how the page rests while it goes through a large one. */
  static async open(file: Blob, rest: Rest = byTimer): Promise<GameFile> {
    const places: Place[] = [];
    let at = 0;
    let isAmongTags = false;
    // Like this, every character is one byte, whatever language the names are in.
    for await (const lines of linesOf(file, rest, 'latin1')) {
      for (const line of lines) {
        const isTag = TAG.test(line);
        if (isTag && !isAmongTags) {
          const last = places.at(-1);
          if (last) last.to = at;
          places.push({ from: at, to: file.size });
        }
        // One of them may be damaged.
        isAmongTags = isTag || (isAmongTags && line.startsWith('['));
        at += line.length + 1;
      }
    }
    const opened = new GameFile(file, places, rest);
    if (!(await opened.beginsWithOldest())) return opened;
    return new GameFile(file, places.toReversed(), rest);
  }

  /** How many games there are in it. */
  get count(): number {
    return this.places.length;
  }

  /** One of the games, counted from 0 and with the latest first, as far as anybody knows. */
  async read(i: number): Promise<FileGame> {
    return readGame(await this.textOf(i));
  }

  /** What the list says about a game, if it has come past it before. */
  seen(i: number): Listed | undefined {
    return this.listed[i];
  }

  /**
   * What the list says about a game, whatever its moves are. Whoever goes through the list quickly
   * comes past hundreds of them. So this reads one after the other and rests in between, and it
   * leaves out a game that nobody waits for any more when its turn comes.
   */
  look(i: number, signal: AbortSignal): Promise<Listed | undefined> {
    return this.turns.inTurn(async () => {
      if (signal.aborted) return;
      const game = takeApart(await this.textOf(i));
      if (!game.failed) await this.rests.after(game.sans.length * PER_MOVE);
      const { source, result, failed } = game;
      // The names are pieces of the text. As long as somebody has one of them, browsers keep all of
      // that text, but not for a copy.
      return (this.listed[i] = structuredClone({ source, result, failed }));
    });
  }

  private textOf(i: number): Promise<string> {
    const { from, to } = this.places[i]!;
    return this.file.slice(from, to).text();
  }

  private async beginsWithOldest(): Promise<boolean> {
    if (this.count < 2) return false;
    const texts = await Promise.all([this.textOf(0), this.textOf(this.count - 1)]);
    const [begin, end] = texts.map((text) => takeApart(text).source.date);
    return !!begin && !!end && begin < end;
  }
}
