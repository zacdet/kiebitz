import { newId } from './id';
import type { Shell } from './mac-shell';
import { isRecord, type Result } from './result';
import type { ProgressStorage } from './storage';

/**
 * Keeps progress in a file of the Mac app. The file only ever grows, so nothing that goes wrong can
 * harm what is in there already. Every line is an entry: the id of the device, or the results that
 * were added together. If there is something twice, the first one counts.
 */
export class MacStorage implements ProgressStorage {
  private readonly file: string;
  /** What was read so far, up to this position. */
  private position = 0;
  private id: string | undefined;
  private readonly results = new Map<string, unknown>();

  constructor(
    private readonly shell: Shell,
    name = 'progress',
  ) {
    this.file = `${name}.jsonl`;
  }

  async device(): Promise<string> {
    await this.readOn();
    if (!this.id) {
      await this.append({ device: newId() });
      // Another window may have been faster.
      await this.readOn();
    }
    if (!this.id) throw new Error('This device cannot keep its id');
    return this.id;
  }

  async read(): Promise<unknown[]> {
    await this.readOn();
    return [...this.results.values()];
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
  private async readOn(): Promise<void> {
    const from = this.position;
    const text = await this.shell.read(this.file, from);
    if (text === undefined) {
      // This is no longer the same file, for example because the player has replaced it.
      this.position = 0;
      this.id = undefined;
      this.results.clear();
      return this.readOn();
    }
    for (const line of text.split('\n')) this.take(line);
    // What comes after the last line break may still be in the middle of being written.
    this.position = Math.max(this.position, from + text.lastIndexOf('\n') + 1);
  }

  private take(line: string): void {
    const entry = parse(line);
    if (Array.isArray(entry)) {
      for (const result of entry.filter(isRecord)) {
        const { id } = result;
        if (typeof id === 'string' && !this.results.has(id)) this.results.set(id, result);
      }
    } else if (isRecord(entry) && typeof entry.device === 'string') {
      this.id ??= entry.device;
    }
  }
}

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
