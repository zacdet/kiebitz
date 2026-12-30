import type { Dialogs } from './dialogs';
import { fileName, fromFile, inPieces } from './file';
import type { Flaw } from './flaw';
import { Games } from './games';
import { newId } from './id';
import type { KnownBlunders } from './known-blunders';
import { inOrder } from './order';
import type { Rest } from './rests';
import { flawOf, isResult, resultVersion, type NewResult, type Result } from './result';
import type { Kept, ProgressStorage } from './storage';
import { Turns } from './turns';
import { Writer } from './writer';

/** All results and games of a player. Every number the app shows is calculated from them. */
export class Progress {
  readonly games: Games;
  private readonly writer: Writer<Recorded>;
  /**
   * The files that are read in or saved, one after the other. The same one may come again before it
   * is finished. And its games come in a few at a time. A file that is saved meanwhile would miss
   * some of them.
   */
  private readonly files = new Turns();
  /**
   * Every result that is kept as far as this window knows: what it has read, and what was recorded
   * here. It never changes, so nobody has to read it again, and it still counts if nobody can.
   */
  private readonly kept = new Map<string, Kept>();

  constructor(
    private readonly storage: ProgressStorage,
    private readonly dialogs: Dialogs,
    knownBlunders?: KnownBlunders,
    /** How the page rests while it goes through a large file. */
    readonly rest?: Rest,
  ) {
    this.games = new Games(storage, knownBlunders);
    this.writer = new Writer(
      () => storage.device(),
      async (results) => {
        await storage.add(results);
        for (const result of results) this.kept.set(result.id, result);
      },
    );
  }

  /** Whether there is anything that could not be written so far, be it a result or part of a game. */
  get notKept(): boolean {
    return this.writer.unwritten.length > 0 || this.games.notKept;
  }

  /** Every kept result this version can read, in the order in which they happened. */
  async results(): Promise<Result[]> {
    return (await this.read()).filter(isResult).sort(inOrder);
  }

  /**
   * The same together with the results that could not be kept, so that these count at least until
   * the app starts again. Whoever shows what comes from them has to show `notKept` as well. This
   * never fails: if nothing can be read, there still is what is known here.
   */
  async resultsKeptOrNot(): Promise<Recorded[]> {
    await this.read().catch(() => {});
    // One may be in both, if it was written and only the answer was lost.
    const results = new Map(this.writer.unwritten.map((result) => [result.id, result]));
    for (const result of this.kept.values()) if (isResult(result)) results.set(result.id, result);
    return [...results.values()].sort(inOrder);
  }

  /**
   * Keeps the result of an attempt. Nobody has to wait for it: whoever asks for the results meanwhile
   * gets this one as well. If it cannot be written, `notKept` says so, and it is tried again with the
   * next result or when somebody asks for the results.
   */
  async record(newResult: NewResult, time = Date.now()): Promise<void> {
    const result: Recorded = { ...newResult, version: resultVersion, id: newId(), time };
    // It would lie there for good, but never be counted or saved.
    if (!isResult({ ...result, device: 'any' })) {
      throw new Error(`This is not a result: ${JSON.stringify(result)}`);
    }
    await this.writer.write(result);
  }

  /**
   * Lets the player put all results and games away in a file, also what only a newer version can
   * read, and what could not be kept: whoever has no room here needs the file all the more.
   */
  async save(now = new Date()): Promise<void> {
    // If nothing can be read, the player hears so before they choose a place.
    await this.read();
    const saved: Promise<void> = this.dialogs.save(
      fileName(now),
      this.content(() => saved),
    );
    await saved;
  }

  /**
   * What belongs into a file. Whoever asks for it has a place for that file. It takes its turn only
   * then, because nobody should have to wait until the player has chosen one.
   */
  private async *content(saved: () => Promise<void>): AsyncGenerator<string> {
    await new Promise<void>((begin) => {
      const turn = this.files.inTurn(() => {
        begin();
        return saved();
      });
      turn.catch(() => {});
    });
    const all = await this.writer.complete(await this.read());
    const results = all.filter((value) => flawOf(value) !== 'broken');
    yield* inPieces(results, this.games.all());
  }

  /**
   * Adds what is in a file the player picks: everything that is not here yet or, if something is
   * wrong with the file, nothing. The answer is how many results are new, and how many games are new
   * or go on. Without a file, there is nothing to say. As a large one takes a while, `onbegin` says
   * when there is one.
   */
  async readIn(
    onbegin?: () => void,
  ): Promise<{ results: number; games: number } | { failed: Flaw } | undefined> {
    // This has to come first. Browsers only open the dialog right after a click.
    const file = await this.dialogs.choose();
    if (!file) return undefined;
    onbegin?.();
    return this.files.inTurn(async () => {
      const content = await fromFile(file, this.rest);
      if ('failed' in content) return content;
      return {
        results: await this.add(content.results),
        games: await this.games.add(content.entries),
      };
    });
  }

  /**
   * Waits for everything that is being written, also from a file or into one. What could not be
   * written gets another chance.
   */
  async catchUp(): Promise<void> {
    await this.files.inTurn(async () => {});
    await Promise.all([this.writer.write(), this.games.catchUp()]);
  }

  /** Adds results from somewhere else and says how many of them are new. */
  private async add(results: readonly Result[]): Promise<number> {
    const added = new Map(results.map((result) => [result.id, result]));
    await this.writer.inTurn(async () => {
      // Not with `results()`, which would wait for this turn to end. And everything once more, in
      // case the storage has lost what was read before.
      for (const { id } of (await this.storage.read()).filter(isResult)) added.delete(id);
      await this.storage.add([...added.values()]);
    });
    return added.size;
  }

  private async read(): Promise<Kept[]> {
    // The games take their own time.
    await this.writer.write();
    for (const result of await this.storage.read(this.kept)) this.kept.set(result.id, result);
    return [...this.kept.values()];
  }
}

/**
 * A result from the moment it is recorded. The device only comes when it is written, because
 * reading its id can fail as well.
 */
export type Recorded = NewResult & Pick<Result, 'version' | 'id' | 'time'>;
