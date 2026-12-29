import type { Games } from '../progress/games';
import type { Found } from '../progress/known-blunders';
import { byTimer, type Rest } from '../progress/rests';
import { pastBlundersIn, type FoundBlunder, type PastBlunder } from './blunders';
import { beginningOf, type RecordedAttempt } from './entry';
import { Game } from './game';
import { openingIn, type FoundOpening } from './opening';
import type { Summary } from './summary';

/** What there is to know about the games of a player without looking at their moves. */
export interface Played {
  games: readonly Summary[];
  /** What the player has tried when a blunder from one of them came again. */
  attempts: readonly RecordedAttempt[];
}

/** What the games of a player say about their mistakes, both in the order in which they happened. */
export interface FromGames {
  blunders: readonly FoundBlunder[];
  /** What they have done since when one of these came again. */
  attempts: readonly RecordedAttempt[];
}

/** What is known about how some games have begun. */
export interface KnownOpenings {
  /** By the ids of the games */
  known: ReadonlyMap<string, FoundOpening>;
  /**
   * Why games are missing there, if any: the app is still looking through them, or nobody can read
   * them at the moment.
   */
  missing: 'toCome' | 'unreadable' | undefined;
}

/** So many games are read at once. On a Mac, each time means to search all of them. */
const AT_ONCE = 10;

/**
 * How long the page rests between two games, in milliseconds. WebKit sometimes clears nothing away
 * for five seconds. With half of this, the page has made 85 MB by then, which is too much on a Mac.
 */
const REST = 100;

/**
 * All blunders of a player in games that are over, and how those games have begun. As long as a game
 * goes on, nobody tells the player that there are any blunders. To find out takes all entries of a
 * game, so each one is looked through only once, and then only again when there is something new in it
 * or the app has another version.
 */
export class PastBlunders {
  /** The look at the latest games. It is there until somebody has looked at the others as well. */
  private latest?: Promise<void>;
  /** The look at those others. */
  private others?: Promise<void>;
  /**
   * What was found in games that have changed meanwhile, or of which something could not be read or
   * written. The next time it may be something else, so it only counts here.
   */
  private readonly notKept = new Map<string, Found>();

  constructor(
    private readonly games: Games,
    private readonly rest: Rest = byTimer,
  ) {}

  /**
   * What is known by now. If there are games that nobody has looked through, that takes a moment, but
   * only for the latest few. When somebody has read in a file with hundreds of them, the others
   * follow by themselves, and the next answer says more.
   *
   * Whoever knows all games already hands them over, so that nobody has to ask twice.
   */
  async look(played?: Played): Promise<FromGames> {
    const { games, attempts } = played ?? {
      games: (await this.games.list()).games,
      attempts: await this.games.attempts(),
    };
    const { knownBlunders } = this.games;
    const blunders = (await this.lookedThrough(games)).flatMap(
      (game) => (knownBlunders.of(game) ?? this.notKept.get(game))?.blunders ?? [],
    );
    return { blunders: blunders.sort((a, b) => a.time - b.time), attempts };
  }

  /**
   * How each of these games has begun, as far as that is known by now. If the app is still looking
   * through some of them, it says that once more after that.
   */
  async *openings(games: readonly Summary[]): AsyncGenerator<KnownOpenings> {
    let over: string[];
    let known: Map<string, FoundOpening>;
    let looks = 0;
    do {
      // Somebody may be looking already, but maybe not at all of these. So that does not count.
      if (!this.latest) looks++;
      over = await this.lookedThrough(games);
      known = this.openingsOf(over);
      const { others } = this;
      if (others && known.size < over.length) {
        yield { known, missing: 'toCome' };
        await others;
        known = this.openingsOf(over);
      }
      // What the storage does not say at the first look gets a second one.
    } while (known.size < over.length && looks < 2);
    yield { known, missing: known.size < over.length ? 'unreadable' : undefined };
  }

  /** How these games have begun, as far as somebody has looked through them. */
  private openingsOf(games: readonly string[]): Map<string, FoundOpening> {
    const { knownBlunders } = this.games;
    const known = new Map<string, FoundOpening>();
    for (const game of games) {
      const opening = knownBlunders.of(game)?.opening ?? this.notKept.get(game)?.opening;
      if (opening) known.set(game, opening);
    }
    return known;
  }

  /** All there is to know about these. Nothing comes for one that is not in its game any more. */
  async recall(some: readonly FoundBlunder[]): Promise<(PastBlunder | undefined)[]> {
    const games = [...new Set(some.map(({ game }) => game))];
    const { entries } = await this.games.entriesOfEach(games);
    const all = entries.flatMap((some) => pastBlundersIn(some));
    return some.map(({ game, time }) => {
      const blunder = all.find((one) => one.game === game && one.time === time);
      if (!blunder) this.games.knownBlunders.forget(game);
      return blunder;
    });
  }

  /** Those of the games that are over, once somebody has looked through the latest of them. */
  private async lookedThrough(games: readonly Summary[]): Promise<string[]> {
    const over = games.filter(({ end }) => end).map(({ id }) => id);
    this.latest ??= this.lookThrough(over);
    await this.latest;
    return over;
  }

  /** Looks through those of the games that need it, and does not wait for all of them. */
  private async lookThrough(games: readonly string[]): Promise<void> {
    const latest: string[] = [];
    const old: string[] = [];
    for (const game of games) {
      const known = this.games.knownBlunders.of(game);
      if (!known?.opening) latest.push(game);
      // What another version has found counts until this one has looked as well.
      else if (known.isOld) old.push(game);
    }
    const others = [...latest.splice(AT_ONCE), ...old];
    await this.lookAt(latest);
    if (others.length > 0) this.others = this.goOnWith(others);
    else this.latest = undefined;
  }

  private async goOnWith(games: string[]): Promise<void> {
    // To look through a game takes a hundred times as much memory as its entries.
    while (games.length > 0) await this.lookAt(games.splice(0, AT_ONCE), () => this.rest(REST));
    this.latest = this.others = undefined;
  }

  private async lookAt(games: readonly string[], rest?: () => Promise<void>): Promise<void> {
    if (games.length === 0) return;
    const { knownBlunders } = this.games;
    knownBlunders.begin(games);
    const { entries: each, isAll } = await this.games.entriesOfEach(games);
    for (const [i, entries] of each.entries()) {
      // Without its beginning, nobody can read it at the moment.
      if (!beginningOf(entries)) continue;
      await rest?.();
      const game = games[i]!;
      const played = Game.of(entries);
      // Everything else about the blunders would take a lot of memory.
      const blunders = pastBlundersIn(entries, played).map(({ time, position }) => ({
        game,
        time,
        position,
      }));
      const found = { blunders, opening: openingIn(played) };
      const isKept = isAll && this.games.isWritten(game) && knownBlunders.keep(game, found);
      if (!isKept) this.notKept.set(game, found);
    }
  }
}
