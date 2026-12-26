import type { Dialogs } from './dialogs';
import { fileName, fromFile, toFile } from './file';
import { newId } from './id';
import { flawOf, formatVersion, isResult, type Flaw, type NewResult, type Result } from './result';
import type { ProgressStorage } from './storage';

/** All results of a player. Every number the app shows is calculated from them. */
export class Progress {
  /** What is being recorded at the moment. */
  private readonly recording = new Set<Promise<void>>();

  constructor(
    private readonly storage: ProgressStorage,
    private readonly dialogs: Dialogs,
  ) {}

  /** Every result this version can read, in the order in which they happened. */
  async results(): Promise<Result[]> {
    const results = (await this.read()).filter(isResult);
    return results.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  }

  /**
   * Keeps the result of an attempt that is over by now. Nobody has to wait for it: whoever asks for
   * the results meanwhile gets this one as well.
   */
  record(newResult: NewResult, time = Date.now()): Promise<void> {
    const recorded: Promise<void> = this.write(newResult, time).finally(() =>
      this.recording.delete(recorded),
    );
    this.recording.add(recorded);
    return recorded;
  }

  private async write(newResult: NewResult, time: number): Promise<void> {
    const device = await this.storage.device();
    const result: Result = { ...newResult, version: formatVersion, id: newId(), device, time };
    // It would lie there for good, but never be counted or saved.
    if (!isResult(result)) throw new Error(`This is not a result: ${JSON.stringify(result)}`);
    await this.storage.add([result]);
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
    for (const { id } of await this.results()) added.delete(id);
    await this.storage.add([...added.values()]);
    return { added: added.size };
  }

  private async read(): Promise<unknown[]> {
    await Promise.allSettled(this.recording);
    return this.storage.read();
  }
}
