import {
  entryVersion,
  flawOfEntry,
  type Entry,
  type Envelope,
  type KeptEntry,
} from '../game/entry';
import { summarize, summaryKinds, type Summary } from '../game/summary';
import { newId } from './id';
import { isAmong, type Kept, type ProgressStorage, type Which } from './storage';
import { Writer } from './writer';

/** All games of a player. Whatever there is to know about one comes from its entries. */
export class Games {
  private readonly writer: Writer<RecordedEntry>;
  /**
   * What was recorded in this window. It still counts if nobody can write or read it any more, at
   * least until the app starts again.
   */
  private readonly recorded: RecordedEntry[] = [];
  /** When the last entry of a game was recorded, for all games that were read or played here. */
  private readonly latest = new Map<string, number>();

  constructor(private readonly storage: ProgressStorage) {
    this.writer = new Writer(
      () => storage.device(),
      (entries) => storage.games.add(entries),
    );
  }

  /** Whether there are entries that could not be written so far. */
  get notKept(): boolean {
    return this.writer.unwritten.length > 0;
  }

  /**
   * Keeps what has happened in a game, in this order. Whoever goes on with a game from before has
   * asked for its entries first. So these are later than all of them, whatever the clock says.
   *
   * Nobody has to wait for it. If it cannot be written, `notKept` says so, and it is tried again
   * with the next one or when somebody asks for a game.
   */
  async record(game: string, entries: readonly Entry[], now = Date.now()): Promise<void> {
    const recorded = entries.map((entry, i) => {
      const time = Math.max(now, (this.latest.get(game) ?? -Infinity) + 1) + i;
      return { ...entry, version: entryVersion, id: newId(), game, time } as const;
    });
    for (const entry of recorded) {
      // It would lie there for good, but never count.
      if (flawOfEntry({ ...entry, device: 'any' })) {
        throw new Error(`This is not an entry: ${JSON.stringify(entry)}`);
      }
    }
    const last = recorded.at(-1);
    if (last) this.latest.set(game, last.time);
    this.recorded.push(...recorded);
    await this.writer.write(...recorded);
  }

  /** Everything that has happened in a game, as far as this version can read it. */
  async entriesOf(game: string): Promise<RecordedEntry[]> {
    const entries = (await this.read({ game })).sort(inOrder);
    const last = entries.at(-1);
    if (last) this.latest.set(game, last.time);
    return entries;
  }

  /** A summary of every game, the latest first. */
  async list(): Promise<Summary[]> {
    return summarize(await this.read({ kinds: summaryKinds }));
  }

  /** All that can be saved, also what only a newer version can read. */
  async all(): Promise<Kept[]> {
    await this.catchUp();
    return (await this.storage.games.read()).filter((entry) => flawOfEntry(entry) !== 'broken');
  }

  /** Adds entries from somewhere else and says how many games are new or go on with them. */
  add(entries: readonly KeptEntry[]): Promise<number> {
    return this.writer.inTurn(async () => {
      const known = await this.storage.games.ids();
      const added = entries.filter(({ id }) => !known.has(id));
      await this.storage.games.add(added);
      return new Set(added.filter(isEntry).map(({ game }) => game)).size;
    });
  }

  /** Waits for everything that is being written. What could not be written gets another chance. */
  async catchUp(): Promise<void> {
    await this.writer.write();
  }

  /** This never fails: if nothing can be read, there still is what was recorded here. */
  private async read(which: Which): Promise<RecordedEntry[]> {
    await this.catchUp();
    const kept = await this.storage.games.read(which).catch(() => []);
    const recorded = this.recorded.filter((entry) => isAmong(entry, which));
    const entries = new Map(recorded.map((entry) => [entry.id, entry]));
    for (const entry of kept) if (isEntry(entry)) entries.set(entry.id, entry);
    return [...entries.values()];
  }
}

/** An entry from the moment it is recorded. The device only comes when it is written. */
export type RecordedEntry = Entry & Omit<Envelope, 'device'>;

const isEntry = (value: unknown): value is KeptEntry => flawOfEntry(value) === undefined;

const inOrder = (a: RecordedEntry, b: RecordedEntry) => a.time - b.time || (a.id < b.id ? -1 : 1);
