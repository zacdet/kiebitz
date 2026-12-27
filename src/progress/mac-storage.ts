import { newId } from './id';
import type { Shell } from './mac-shell';
import { isRecord, type Result } from './result';
import type { Entry, Ids, ProgressStorage } from './storage';

/**
 * Keeps progress in a file of the Mac app. The file only ever grows, so nothing that goes wrong can
 * harm what is in there already. Every line is an entry: the id of the device, or the results that
 * were added together. If there is something twice, the first one counts.
 */
export class MacStorage implements ProgressStorage {
  private readonly file: string;
  private contents = new Contents();

  constructor(
    private readonly shell: Shell,
    name = 'progress',
  ) {
    this.file = `${name}.jsonl`;
  }

  async device(): Promise<string> {
    let { device } = await this.readOn();
    if (!device) {
      await this.append({ device: newId() });
      // Another window may have been faster.
      ({ device } = await this.readOn());
    }
    if (!device) throw new Error('This device cannot keep its id');
    return device;
  }

  async read(known?: Ids): Promise<Entry[]> {
    // Whoever knows nothing gets what is in the file now, whatever has happened to it.
    const { results } = known?.size ? await this.readOn() : await this.readAll();
    return [...results.values()].filter(({ id }) => !known?.has(id));
  }

  async add(results: readonly Result[]): Promise<void> {
    if (results.length > 0) await this.append(results);
  }

  /**
   * Adds an entry between two line breaks. If only a part of it gets into the file, that part is
   * not JSON and does not count. And the next entry still starts on a line of its own.
   */
  private async append(entry: unknown): Promise<void> {
    await this.shell.append(this.file, `\n${plainText(entry)}\n`);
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

/** What is in the file, as far as it was read. */
class Contents {
  /** Up to here, every line is complete. */
  end = 0;
  /** What is right before the end. There are ids and times in it, so no other file has the same. */
  lastPart = '';
  device: string | undefined;
  readonly results = new Map<string, Entry>();

  /** Takes in what is in the file from a position on. */
  take(text: string, from: number): void {
    for (const line of text.split('\n')) {
      const entry = parse(line);
      if (Array.isArray(entry)) entry.filter(isEntry).forEach((result) => this.keep(result));
      else if (isRecord(entry) && typeof entry.device === 'string') this.device ??= entry.device;
    }
    // What comes after the last line break may still be in the middle of being written.
    const complete = text.slice(0, text.lastIndexOf('\n') + 1);
    this.end = from + complete.length;
    this.lastPart = complete.slice(-100);
  }

  private keep(result: Entry): void {
    if (!this.results.has(result.id)) this.results.set(result.id, result);
  }
}

const isEntry = (value: unknown): value is Entry => isRecord(value) && typeof value.id === 'string';

/** As JSON in which every character is one byte, so that positions in the text are those in the file. */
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
