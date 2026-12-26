import type { Dialogs } from './dialogs';
import { fileName, fromFile, toFile } from './file';
import { newId } from './id';
import { flawOf, formatVersion, isResult, type Flaw, type NewResult, type Result } from './result';
import type { Entry, ProgressStorage } from './storage';

/** All results of a player. Every number the app shows is calculated from them. */
export class Progress {
  /** Results that could not be written so far. */
  private unwritten: Unwritten[] = [];
  /**
   * Everything is written one after the other, so the next one waits for this. If two overlapped,
   * one that works could forget what the other could not write.
   */
  private lastWrite: Promise<unknown> = Promise.resolve();
  /** Everything that was read so far. It never changes, so nobody has to read it again. */
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly storage: ProgressStorage,
    private readonly dialogs: Dialogs,
  ) {}

  /** Whether there are results that could not be written so far. */
  get notKept(): boolean {
    return this.unwritten.length > 0;
  }

  /** Every result this version can read, in the order in which they happened. */
  async results(): Promise<Result[]> {
    const results = (await this.read()).filter(isResult);
    return results.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  }

  /**
   * Keeps the result of an attempt that is over by now. Nobody has to wait for it: whoever asks for
   * the results meanwhile gets this one as well. If it cannot be written, `notKept` says so, and it
   * is tried again with the next result or when somebody asks for the results.
   */
  async record(newResult: NewResult, time = Date.now()): Promise<void> {
    const result: Unwritten = { ...newResult, version: formatVersion, id: newId(), time };
    // It would lie there for good, but never be counted or saved.
    if (!isResult({ ...result, device: 'any' })) {
      throw new Error(`This is not a result: ${JSON.stringify(result)}`);
    }
    await this.inTurn(() => this.write(result));
  }

  /** Lets the player put all results away in a file, also those only a newer version can read. */
  async save(now = new Date()): Promise<void> {
    const results = (await this.read()).filter((value) => flawOf(value) !== 'broken');
    await this.dialogs.save(fileName(now), toFile(results));
  }

  /**
   * Adds the results from a file the player picks: all that are not here yet or, if something is
   * wrong with the file, none. Without a file, there is nothing to say.
   */
  async readIn(): Promise<{ added: number } | { failed: Flaw } | undefined> {
    // This has to come first. Browsers only open the dialog right after a click.
    const content = await this.dialogs.choose();
    if (content === undefined) return undefined;
    const file = fromFile(content);
    if ('failed' in file) return file;
    const added = new Map(file.results.map((result) => [result.id, result]));
    return this.inTurn(async () => {
      // Not with `results()`, which would wait for this turn to end. And everything once more, in
      // case the storage has lost what was read before.
      for (const { id } of (await this.storage.read()).filter(isResult)) added.delete(id);
      await this.storage.add([...added.values()]);
      return { added: added.size };
    });
  }

  /** Waits for everything that is being written. What could not be written gets another chance. */
  async catchUp(): Promise<void> {
    await this.inTurn(() => this.write());
  }

  private async read(): Promise<Entry[]> {
    await this.catchUp();
    for (const entry of await this.storage.read(this.entries)) this.entries.set(entry.id, entry);
    return [...this.entries.values()];
  }

  /** Writes results, together with those that could not be written so far. */
  private async write(...results: Unwritten[]): Promise<void> {
    const all = [...this.unwritten, ...results];
    if (all.length === 0) return;
    try {
      const device = await this.storage.device();
      await this.storage.add(all.map((result) => ({ ...result, device })));
      this.unwritten = [];
    } catch {
      this.unwritten = all;
    }
  }

  /** Does something that writes, as soon as everything before it is written or has failed. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = this.lastWrite.then(work, work);
    this.lastWrite = done;
    return done;
  }
}

/** A result before it is written. The device comes last, because reading its id can fail as well. */
type Unwritten = NewResult & Pick<Result, 'version' | 'id' | 'time'>;
