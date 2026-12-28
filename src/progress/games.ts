import {
  entryVersion,
  flawOfEntry,
  shortId,
  type Entry,
  type KeptEntry,
  type RecordedEntry,
} from '../game/entry';
import { summarize, summaryKinds, type Summary } from '../game/summary';
import { newId } from './id';
import { inOrder } from './order';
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
  /** The last entry of every game that was read or played here. */
  private readonly latest = new Map<string, RecordedEntry>();
  private hasFailed = false;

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

  /** Whether the storage did not answer the latest question, so that there may be more games. */
  get notRead(): boolean {
    return this.hasFailed;
  }

  /**
   * Keeps what has happened in a game, in this order. Whoever goes on with a game from before has
   * asked for its entries first. So these come after the last one of them, whatever the clock says.
   *
   * Nobody has to wait for it. If it cannot be written, `notKept` says so, and it is tried again
   * with the next one or when somebody asks for a game.
   */
  async record(game: string, entries: readonly Entry[], now = Date.now()): Promise<void> {
    const recorded: RecordedEntry[] = [];
    let last = this.latest.get(game);
    for (const entry of entries) {
      const time = last ? Math.max(now, last.time + 1) : now;
      const link = last && { after: shortId(last.id) };
      last = { ...entry, ...link, version: entryVersion, id: newId(), game, time } as RecordedEntry;
      // It would lie there for good, but never count.
      if (flawOfEntry({ ...last, device: 'any' })) {
        throw new Error(`This is not an entry: ${JSON.stringify(last)}`);
      }
      recorded.push(last);
    }
    this.goOnAfter(last);
    this.recorded.push(...recorded);
    await this.writer.write(...recorded);
  }

  /** Everything that has happened in a game, as far as this version can read it. */
  async entriesOf(game: string): Promise<RecordedEntry[]> {
    const entries = (await this.read({ field: 'game', values: [game] })).sort(inOrder);
    this.goOnAfter(entries.at(-1));
    return entries;
  }

  /** A summary of every game, the latest first. */
  async list(): Promise<Summary[]> {
    return summarize(await this.read(forTheList));
  }

  /**
   * All that can be saved, also what only a newer version can read, and what could not be kept. It
   * comes in as many parts as the storage hands out.
   */
  async *all(): AsyncGenerator<Kept[]> {
    await this.catchUp();
    // First of all, because it may be written meanwhile, but behind what was read by then.
    const notKept = await this.writer.complete([]);
    const ids = new Set<string>();
    const once = (entries: readonly Kept[]) =>
      entries.filter(({ id }) => !ids.has(id) && ids.add(id));
    for await (const some of this.storage.games.all()) {
      yield once(some).filter((entry) => flawOfEntry(entry) !== 'broken');
    }
    yield once(notKept);
  }

  /** Adds entries from somewhere else and says how many games are new or go on with them. */
  async add(entries: readonly KeptEntry[]): Promise<number> {
    const known = await this.writer.inTurn(() => this.storage.games.ids());
    const added = entries.filter(({ id }) => !known.has(id));
    const games = [...Map.groupBy(added, ({ game }) => game).values()];
    // Whoever plays meanwhile waits for a few of them at most.
    while (games.length > 0) {
      const [moves, others] = inTwoParts(games.splice(0, 10));
      await this.writer.inTurn(async () => {
        await this.storage.games.add(moves);
        await this.storage.games.add(others);
      });
    }
    return new Set(added.filter(isEntry).map(({ game }) => game)).size;
  }

  /** Waits for everything that is being written. What could not be written gets another chance. */
  async catchUp(): Promise<void> {
    await this.writer.write();
  }

  /** What happens next in this game comes after this entry, unless a later one is known already. */
  private goOnAfter(last: RecordedEntry | undefined): void {
    const known = last && this.latest.get(last.game);
    if (last && (!known || inOrder(known, last) < 0)) this.latest.set(last.game, last);
  }

  /** This never fails: if nothing can be read, there still is what was recorded here. */
  private async read(which: Which): Promise<RecordedEntry[]> {
    await this.catchUp();
    const kept = await this.storage.games.read(which).catch(() => undefined);
    this.hasFailed = !kept;
    const recorded = this.recorded.filter((entry) => isAmong(entry, which));
    const entries = new Map(recorded.map((entry) => [entry.id, entry]));
    for (const entry of kept ?? []) if (isEntry(entry)) entries.set(entry.id, entry);
    return [...entries.values()];
  }
}

/** What a list of all games is made of. */
const forTheList: Which = { field: 'kind', values: summaryKinds };

/**
 * What is added to some games, in two parts. The moves of whole games come first. They are nearly
 * all there is, and on a Mac, a list of all games can pass over them like this. If the second part
 * does not get there, the game has no beginning and does not count. But what goes on in a game stays
 * together in that part: without what was taken back, a move could count for something else.
 */
function inTwoParts(games: readonly (readonly KeptEntry[])[]): [KeptEntry[], KeptEntry[]] {
  const parts: [KeptEntry[], KeptEntry[]] = [[], []];
  for (const game of games) {
    const isWhole = game.some(({ kind }) => kind === 'beginning');
    for (const entry of game) parts[isWhole && !isAmong(entry, forTheList) ? 0 : 1].push(entry);
  }
  return parts;
}

const isEntry = (value: unknown): value is KeptEntry => flawOfEntry(value) === undefined;
