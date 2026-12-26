import type { Dialogs } from './dialogs';
import { fileName, fromFile, toFile } from './file';
import { newId } from './id';
import { flawOf, isResult, type Flaw, type Outcome, type Result } from './result';
import type { ProgressStorage } from './storage';

/** All results of a player. Every number the app shows is calculated from them. */
export class Progress {
  constructor(
    private readonly storage: ProgressStorage,
    private readonly dialogs: Dialogs,
  ) {}

  /** Every result, in the order in which they happened. */
  async results(): Promise<Result[]> {
    const results = (await this.storage.read()).filter(isResult);
    return results.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  }

  /** Keeps the outcome of an attempt that is over by now. */
  async record(outcome: Outcome, time = Date.now()): Promise<void> {
    const device = await this.storage.device();
    const result: Result = { ...outcome, version: 1, id: newId(), device, time };
    // One of these would be enough to make a file with it unreadable.
    if (!isResult(result)) throw new Error(`This is not a result: ${JSON.stringify(result)}`);
    await this.storage.add([result]);
  }

  /** Lets the player put all results away in a file, also those only a newer version can read. */
  async save(now = new Date()): Promise<void> {
    const results = (await this.storage.read()).filter((value) => flawOf(value) !== 'broken');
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
}
