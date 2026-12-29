import {
  flawOfEntry,
  shortId,
  versionOf,
  type Beginning,
  type Entry,
  type KeptEntry,
  type RecordedAttempt,
  type RecordedEntry,
} from '../game/entry';
import { haltKinds, summarize, summaryKinds, type Summary } from '../game/summary';
import { idFrom, newId } from './id';
import { KnownBlunders } from './known-blunders';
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
  /**
   * The last entry of every game that was read or played here, and only what the next one needs from
   * it. Somebody may go through hundreds of games, and all that the engine has found may be in one.
   */
  private readonly latest = new Map<string, Last>();
  private hasFailed = false;

  constructor(
    private readonly storage: ProgressStorage,
    /** What somebody has found in the games. When something is added to one, it is forgotten. */
    readonly knownBlunders = new KnownBlunders(),
  ) {
    this.writer = new Writer(
      () => storage.device(),
      (entries) => this.write(entries),
    );
  }

  /** Whether there are entries that could not be written so far. */
  get notKept(): boolean {
    return this.writer.unwritten.length > 0;
  }

  /** Whether everything that was recorded in a game is written by now. */
  isWritten(game: string): boolean {
    return !this.writer.unwritten.some((entry) => entry.game === game);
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
      const next = {
        ...entry,
        ...link,
        version: versionOf(entry),
        id: newId(),
        game,
        time,
      } as RecordedEntry;
      recorded.push(next);
      last = next;
    }
    this.count(recorded);
    await this.writer.write(...recorded);
  }

  /**
   * Keeps a game that was played elsewhere. The ids of its entries follow from the one of the game.
   * So it is there only once, however often somebody reads it in, also on two devices whose games
   * come together later. If it is there already, but for the other side, the player has this one from
   * now on.
   */
  async keep(
    game: string,
    entries: readonly [Beginning, ...Entry[]],
    now = Date.now(),
  ): Promise<void> {
    const [beginning] = entries;
    const before = (await this.entriesOf(game)).findLast((entry) => entry.kind === 'beginning');
    if (before) {
      if (before.player !== beginning.player) await this.record(game, [beginning], now);
      return;
    }
    const ids = entries.map((_, i) => idFrom(`${game} ${i}`));
    const recorded = entries.map((entry, i) => {
      const link = i > 0 && { after: shortId(ids[i - 1]!) };
      const envelope = { version: versionOf(entry), id: ids[i], game, time: now + i };
      return { ...entry, ...link, ...envelope } as RecordedEntry;
    });
    this.count(recorded);
    // What is written together may only come back together. Like this, whoever asks for the list of
    // all games does without the moves. And as long as there are only those, the game does not count.
    const { moves = [], others = [] } = Object.groupBy(recorded, ({ kind }) =>
      kind === 'move' ? 'moves' : 'others',
    );
    await Promise.all([this.writer.write(...moves), this.writer.write(...others)]);
  }

  /**
   * Everything that has happened in a game, as far as this version can read it, up to where something
   * is missing. An entry only counts if the one that it names is there and counts as well: what is
   * left of a file that was not read in to its end lacks everything that was taken back.
   */
  async entriesOf(game: string): Promise<RecordedEntry[]> {
    const { entries } = await this.entriesOfEach([game]);
    return entries[0]!;
  }

  /**
   * The same for several games at once, which takes less time than one after the other. If the
   * storage does not answer, this is only what was recorded here, and so it may not be all.
   */
  async entriesOfEach(
    games: readonly string[],
  ): Promise<{ entries: RecordedEntry[][]; isAll: boolean }> {
    const { entries, others, isAll } = await this.read({ field: 'game', values: games });
    const mine = Map.groupBy(entries, ({ game }) => game);
    // Nobody here can read these, but they are not missing.
    const unread = Map.groupBy(others, (entry) => (entry as Partial<KeptEntry>).game);
    const each = games.map((game) => {
      const known = new Set(unread.get(game)?.map(({ id }) => shortId(id)));
      const counting = asTheyFollow(mine.get(game) ?? [], known);
      this.goOnAfter(counting.at(-1));
      return counting;
    });
    return { entries: each, isAll };
  }

  /**
   * A summary of every game, the latest first. There may be more halts than everything else that it
   * comes from. So they are only read for whoever wants to say why a game does not count. If the
   * storage does not answer, there is only what was recorded here, and so it may not be all.
   */
  async list({ withHalts = false } = {}): Promise<{ games: Summary[]; isAll: boolean }> {
    const { entries, isAll } = await this.read(withHalts ? summarized : withoutHalts);
    return { games: summarize(entries), isAll };
  }

  /**
   * All attempts at the blunders of all games, in the order in which they happened. They count even
   * if something is missing before them: each of them says by itself what it was about.
   */
  async attempts(): Promise<RecordedAttempt[]> {
    const { entries } = await this.read({ field: 'kind', values: ['attempt'] });
    return entries.filter((entry) => entry.kind === 'attempt').sort(inOrder);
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

  /**
   * Adds entries from somewhere else and says how many games are new or go on with them. There may be
   * many megabytes of them, so only some come at a time, and it goes through them twice.
   *
   * The moves of whole games come first. They are nearly all there is, and as long as a game has no
   * beginning, it does not count. What the list of all games needs comes at the end. So does the
   * last entry before the end of a game, or the board could show an end that the list does not know.
   * What goes on in a game that is here already comes then as well, and all of it together.
   *
   * The halts and the attempts at blunders come in between, because what is added together may only
   * come back together: neither with the moves, for whoever asks for them, nor with the rest, for
   * whoever does without them.
   */
  async add(entries: Lots<KeptEntry>): Promise<number> {
    const known = await this.writer.inTurn(() => this.storage.games.ids());
    const added = new Set<string>();
    const whole = new Set<string>();
    const beforeEnd = new Set<string>();
    for await (const some of entries) {
      for (const entry of some) {
        if (known.has(entry.id)) continue;
        if (isEntry(entry)) added.add(entry.game);
        if (entry.kind === 'beginning' && !entry.after) whole.add(entry.game);
        if (entry.kind === 'end') beforeEnd.add(entry.after);
      }
    }
    const between: KeptEntry[] = [];
    const others: KeptEntry[] = [];
    const addSome = (some: KeptEntry[]) => this.writer.inTurn(() => this.write(some));
    // Whoever plays meanwhile waits for a few of them at most.
    for await (const some of entries) {
      const moves: KeptEntry[] = [];
      for (const entry of some) {
        if (known.has(entry.id)) continue;
        const isLast = isAmong(entry, withoutHalts) || beforeEnd.has(shortId(entry.id));
        if (!whole.has(entry.game) || isLast) others.push(entry);
        else (isAmong(entry, haltsAndAttempts) ? between : moves).push(entry);
      }
      await addSome(moves);
    }
    for (const some of [between, others]) {
      const games = [...Map.groupBy(some, ({ game }) => game).values()];
      while (games.length > 0) await addSome(games.splice(0, 10).flat());
    }
    // Of some games, there may only be what is left of a file that was not read in to its end.
    const beginnings = await this.storage.games.read({ field: 'kind', values: ['beginning'] });
    const games = beginnings.filter((entry) => isEntry(entry)).map(({ game }) => game);
    return new Set(games.filter((game) => added.has(game))).size;
  }

  /** Waits for everything that is being written. What could not be written gets another chance. */
  async catchUp(): Promise<void> {
    await this.writer.write();
  }

  /** Adds entries to their games, and nobody relies any more on what was found there without them. */
  private async write(entries: readonly KeptEntry[]): Promise<void> {
    // Before, because the app may end meanwhile, and after, because another window may look meanwhile.
    this.forget(entries);
    await this.storage.games.add(entries);
    this.forget(entries);
  }

  /** These entries count here from now on, even if nobody can write them. */
  private count(recorded: readonly RecordedEntry[]): void {
    for (const entry of recorded) {
      // It would lie there for good, but never count.
      if (flawOfEntry({ ...entry, device: 'any' })) {
        throw new Error(`This is not an entry: ${JSON.stringify(entry)}`);
      }
    }
    this.goOnAfter(recorded.at(-1));
    this.recorded.push(...recorded);
    this.forget(recorded);
  }

  private forget(entries: readonly RecordedEntry[]): void {
    // An attempt at a blunder changes nothing about the game.
    const others = entries.filter(({ kind }) => kind !== 'attempt');
    for (const game of new Set(others.map(({ game }) => game))) this.knownBlunders.forget(game);
  }

  /** What happens next in this game comes after this entry, unless a later one is known already. */
  private goOnAfter(last: Last | undefined): void {
    if (!last) return;
    const { id, game, time } = last;
    const known = this.latest.get(game);
    if (!known || inOrder(known, last) < 0) this.latest.set(game, { id, game, time });
  }

  /**
   * The entries, and besides them the others that this version cannot read. This never fails: if
   * nothing can be read, there still is what was recorded here, but then it may not be all.
   */
  private async read(
    which: Which,
  ): Promise<{ entries: RecordedEntry[]; others: Kept[]; isAll: boolean }> {
    await this.catchUp();
    const kept = await this.storage.games.read(which).catch(() => undefined);
    this.hasFailed = !kept;
    const recorded = this.recorded.filter((entry) => isAmong(entry, which));
    const entries = new Map(recorded.map((entry) => [entry.id, entry]));
    const others: Kept[] = [];
    for (const entry of kept ?? []) {
      if (isEntry(entry)) entries.set(entry.id, entry);
      else others.push(entry);
    }
    return { entries: [...entries.values()], others, isAll: !!kept };
  }
}

type Last = Pick<RecordedEntry, 'id' | 'game' | 'time'>;

/**
 * The entries of a game that count, in their order. The entry that one of them names is among those
 * before it or already known. That may be later by the clock: if a game was read in on two devices,
 * one of them may have gone on with it before the other one had it at all.
 */
function asTheyFollow(entries: readonly RecordedEntry[], known: Set<string>): RecordedEntry[] {
  const counting: RecordedEntry[] = [];
  const waiting: RecordedEntry[] = [];
  const follows = ({ after }: RecordedEntry) => !after || known.has(after);
  for (const entry of entries.toSorted(inOrder)) {
    let next = follows(entry) ? entry : undefined;
    if (!next) waiting.push(entry);
    while (next) {
      counting.push(next);
      known.add(shortId(next.id));
      // Those that have waited for it are earlier than all that is still to come.
      const first = waiting.findIndex(follows);
      next = first < 0 ? undefined : waiting.splice(first, 1)[0];
    }
  }
  return counting;
}

/** Everything that the summary of a game comes from. */
const summarized: Which = { field: 'kind', values: [...summaryKinds, ...haltKinds] };
/** The same without what only says more exactly why a game does not count. */
const withoutHalts: Which = { field: 'kind', values: summaryKinds };

/** What somebody asks for without the moves around it, and does not want with the list of all games. */
const haltsAndAttempts: Which = { field: 'kind', values: [...haltKinds, 'attempt'] };

/** Many of something, but only some at a time, and all of them again whenever somebody asks. */
type Lots<T> = Iterable<readonly T[]> | AsyncIterable<readonly T[]>;

const isEntry = (value: unknown): value is KeptEntry => flawOfEntry(value) === undefined;
