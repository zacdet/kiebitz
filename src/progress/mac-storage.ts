import type { KeptEntry } from '../game/entry';
import { isRecord } from './flaw';
import { newId } from './id';
import type { Shell } from './mac-shell';
import type { Result } from './result';
import {
  isAmong,
  type GameStorage,
  type Ids,
  type Kept,
  type ProgressStorage,
  type Which,
} from './storage';

/**
 * Keeps progress in two files of the Mac app. They only ever grow, so nothing that goes wrong can
 * harm what is in there already. Every line of the first one is the id of the device or an array of
 * results that were added together. If there is something twice, the first one counts.
 */
export class MacStorage implements ProgressStorage {
  private readonly file: string;
  private contents = new Contents();
  readonly games: GameStorage;

  /**
   * With a name, the files belong to somebody else than without it. The games are read in pieces of
   * so many characters.
   */
  constructor(
    private readonly shell: Shell,
    name?: string,
    piece = 64 * 1024,
  ) {
    const prefix = name ? `${name}.` : '';
    this.file = `${prefix}progress.jsonl`;
    this.games = new MacGames(shell, `${prefix}games.jsonl`, piece);
  }

  async device(): Promise<string> {
    let { device } = await this.readOn();
    if (!device) {
      await this.shell.append(this.file, lineWith({ device: newId() }));
      // Another window may have been faster.
      ({ device } = await this.readOn());
    }
    if (!device) throw new Error('This device cannot keep its id');
    return device;
  }

  async read(known?: Ids): Promise<Kept[]> {
    // Whoever knows nothing gets what is in the file now, whatever has happened to it.
    const { results } = known?.size ? await this.readOn() : await this.readAll();
    return [...results.values()].filter(({ id }) => !known?.has(id));
  }

  async add(results: readonly Result[]): Promise<void> {
    if (results.length > 0) await this.shell.append(this.file, lineWith(results));
  }

  /** Reads what was added since the last time, in this window or in another one. */
  private async readOn(): Promise<Contents> {
    const { contents } = this;
    const { end, lastPart } = contents;
    const text = await this.shell.read(this.file, end - lastPart.length);
    // Otherwise it is another file by now, for example because the player has replaced it.
    if (!text?.startsWith(lastPart)) return this.readAll();
    contents.take(text, end - lastPart.length);
    return contents;
  }

  private async readAll(): Promise<Contents> {
    const contents = new Contents();
    contents.take((await this.shell.read(this.file, 0)) ?? '', 0);
    // Not before it is complete, because somebody else may be reading on meanwhile.
    this.contents = contents;
    return contents;
  }
}

/**
 * Every line of its file is an array of entries that were added to a game together. There may be
 * many megabytes of them, and the Mac app needs four times as much memory as it hands over at once.
 * So they come and go piece by piece, and the page keeps only what somebody has asked for.
 */
class MacGames implements GameStorage {
  constructor(
    private readonly shell: Shell,
    private readonly file: string,
    private readonly piece: number,
  ) {}

  async read(which?: Which): Promise<Kept[]> {
    const found = new Map<string, Kept>();
    await this.each(which, (entry) => {
      if ((!which || isAmong(entry, which)) && !found.has(entry.id)) found.set(entry.id, entry);
    });
    return [...found.values()];
  }

  async ids(): Promise<Ids> {
    const ids = new Set<string>();
    await this.each(undefined, ({ id }) => ids.add(id));
    return ids;
  }

  /** Goes through the whole file and hands out every line in which there may be such entries. */
  private async each(which: Which | undefined, take: (entry: Kept) => void): Promise<void> {
    const signs = signsOf(which);
    let from = 0;
    let rest = '';
    for (;;) {
      const piece = await this.shell.read(this.file, from, this.piece);
      const lines = (rest + (piece ?? '')).split('\n');
      // This one may go on in the next piece.
      if (piece) rest = lines.pop()!;
      for (const line of lines) {
        // Most lines are of no interest, and it takes much more time and memory to parse them all.
        if (signs.some((sign) => line.includes(sign))) keptIn(line).forEach(take);
      }
      if (!piece) return;
      from += piece.length;
    }
  }

  /** Of every game, this adds all entries or none, because they share a line. */
  async add(entries: readonly KeptEntry[]): Promise<void> {
    let text = '';
    for (const together of Map.groupBy(entries, ({ game }) => game).values()) {
      const line = lineWith(together);
      if (text && text.length + line.length > this.piece) {
        await this.shell.append(this.file, text);
        text = '';
      }
      text += line;
    }
    if (text) await this.shell.append(this.file, text);
  }
}

/** One of these is in every line with such an entry. */
function signsOf(which?: Which): string[] {
  if (!which) return ['"id":'];
  if ('game' in which) return [`"game":${plainText(which.game)}`];
  return which.kinds.map((kind) => `"kind":${plainText(kind)}`);
}

/**
 * A line of its own, between two line breaks. If only a part of it gets into the file, that part is
 * not JSON and does not count. And the next one still starts on a line of its own.
 */
const lineWith = (content: unknown) => `\n${plainText(content)}\n`;

/** What was added with this line. */
function keptIn(line: string): Kept[] {
  const all = parse(line);
  return Array.isArray(all) ? all.filter(isKept) : [];
}

/** What is in the file, as far as it was read. */
class Contents {
  /** Up to here, every line is complete. */
  end = 0;
  /** What is right before the end. There are ids and times in it, so no other file has the same. */
  lastPart = '';
  device: string | undefined;
  readonly results = new Map<string, Kept>();

  /** Takes in what is in the file from a position on. */
  take(text: string, from: number): void {
    for (const line of text.split('\n')) {
      const content = parse(line);
      if (Array.isArray(content)) content.filter(isKept).forEach((result) => this.keep(result));
      else if (isRecord(content) && typeof content.device === 'string')
        this.device ??= content.device;
    }
    // What comes after the last line break may still be in the middle of being written.
    const complete = text.slice(0, text.lastIndexOf('\n') + 1);
    this.end = from + complete.length;
    this.lastPart = complete.slice(-100);
  }

  private keep(result: Kept): void {
    if (!this.results.has(result.id)) this.results.set(result.id, result);
  }
}

const isKept = (value: unknown): value is Kept => isRecord(value) && typeof value.id === 'string';

/** As JSON with one byte per character, so that positions in the text are those in the file. */
function plainText(value: unknown): string {
  return JSON.stringify(value).replace(
    /[^\x20-\x7e]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

function parse(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}
