import type { Games } from '../progress/games';
import { byTimer, type Rest } from '../progress/rests';
import { pastBlundersIn, type FoundBlunder, type PastBlunder } from './blunders';
import { beginningOf, type RecordedAttempt } from './entry';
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

/** So many games are read at once. On a Mac, each time means to search all of them. */
const AT_ONCE = 10;

/** How long the page rests between two games, in milliseconds. */
const REST = 50;

/**
 * All blunders of a player in games that are over. As long as a game goes on, nobody tells the player
 * that there are any. To find them takes all entries of a game, so each one is looked through only
 * once, and then only again when there is something new in it or the app has another version.
 */
export class PastBlunders {
  /** The look at the latest games. It is there until somebody has looked at the others as well. */
  private latest?: Promise<void>;
  /**
   * What was found in games that have changed meanwhile, or of which something could not be read or
   * written. The next time it may be something else, so it only counts here.
   */
  private readonly notKept = new Map<string, FoundBlunder[]>();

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
    const over = games.filter(({ end }) => end).map(({ id }) => id);
    this.latest ??= this.lookThrough(over);
    await this.latest;
    const { knownBlunders } = this.games;
    const blunders = over.flatMap(
      (game) => knownBlunders.of(game)?.blunders ?? this.notKept.get(game) ?? [],
    );
    return { blunders: blunders.sort((a, b) => a.time - b.time), attempts };
  }

  /** All there is to know about these. Nothing comes for one that is not in its game any more. */
  async recall(some: readonly FoundBlunder[]): Promise<(PastBlunder | undefined)[]> {
    const games = [...new Set(some.map(({ game }) => game))];
    const { entries } = await this.games.entriesOfEach(games);
    const all = entries.flatMap(pastBlundersIn);
    return some.map(({ game, time }) => {
      const blunder = all.find((one) => one.game === game && one.time === time);
      if (!blunder) this.games.knownBlunders.forget(game);
      return blunder;
    });
  }

  /** Looks through those of the games that need it, and does not wait for all of them. */
  private async lookThrough(games: readonly string[]): Promise<void> {
    const { knownBlunders } = this.games;
    const latest = games.filter((game) => !knownBlunders.of(game));
    // What another version has found counts until this one has looked as well.
    const old = games.filter((game) => knownBlunders.of(game)?.isOld);
    const others = [...latest.splice(AT_ONCE), ...old];
    await this.lookAt(latest);
    void this.goOnWith(others);
  }

  private async goOnWith(games: string[]): Promise<void> {
    // To look through a game takes a hundred times as much memory as its entries.
    while (games.length > 0) await this.lookAt(games.splice(0, AT_ONCE), () => this.rest(REST));
    this.latest = undefined;
  }

  private async lookAt(games: readonly string[], rest?: () => Promise<void>): Promise<void> {
    if (games.length === 0) return;
    const { knownBlunders } = this.games;
    knownBlunders.begin(games);
    const { entries: each, isAll } = await this.games.entriesOfEach(games);
    for (const [i, entries] of each.entries()) {
      await rest?.();
      // Without its beginning, nobody can read it at the moment.
      if (!beginningOf(entries)) continue;
      const game = games[i]!;
      // Everything else about them would take a lot of memory.
      const found = pastBlundersIn(entries).map(({ time, position }) => ({ game, time, position }));
      const isKept = isAll && this.games.isWritten(game) && knownBlunders.keep(game, found);
      if (!isKept) this.notKept.set(game, found);
    }
  }
}
