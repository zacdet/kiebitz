import type { FoundBlunder } from '../game/blunders';
import type { FoundOpening } from '../game/opening';
import { isNumber, isRecord, isText, isTime } from './flaw';
import { newId } from './id';
import { isRecent } from './week';

/** Where something outlasts the page, such as `localStorage`. */
type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** What somebody has found in a game. */
export interface Found {
  blunders: FoundBlunder[];
  opening: FoundOpening;
}

/**
 * Which blunders there are in each game, and how it has begun. That comes from all of its entries,
 * and nobody can wait for hundreds of games whenever the start page opens. So this remembers what
 * somebody has found there. It is only a shortcut: whatever gets lost here, the app finds once more.
 *
 * It may also be wrong. A browser that crashes loses what it has written here last, maybe that
 * something was added to a game. And on a Mac, somebody can put another file in the place of the
 * games. So after a week, the app looks again.
 */
export class KnownBlunders {
  /** What could not be kept. It still counts until the app starts again. */
  private readonly notKept = new Map<string, string>();
  /** What was there about some games when somebody began to look through them. */
  private readonly before = new Map<string, string | undefined>();

  constructor(
    /** This version of the app. Another one may have other rules for what a blunder is. */
    private readonly version = '',
    private readonly shelf?: () => Shelf,
  ) {}

  /**
   * What is known about a game, and whether it is time to look again, because that was long ago or
   * another version of the app has found it. Nothing, if nobody has looked through the game since
   * something was added to it. The first versions did not look at the opening.
   */
  of(game: string): (Pick<Found, 'blunders'> & Partial<Found> & { isOld: boolean }) | undefined {
    const known = read(this.textOf(game));
    return (
      known && {
        blunders: known.blunders.map(({ time, position }) => ({ game, time, position })),
        ...(known.opening && { opening: known.opening }),
        isOld: known.by !== this.version || !isRecent(known.at),
      }
    );
  }

  /** Somebody begins to look through these games. */
  begin(games: readonly string[]): void {
    this.before.clear();
    for (const game of games) this.before.set(game, this.textOf(game));
  }

  /**
   * This is what they have found in one of them. If something was added to it meanwhile, nobody keeps
   * that, and the answer is no.
   */
  keep(game: string, { blunders: found, opening }: Found): boolean {
    if (this.before.get(game) !== this.textOf(game)) return false;
    const blunders = found.map(({ time, position }) => ({ time, position }));
    const written: Written = { by: this.version, at: Date.now(), blunders, opening };
    this.write(game, JSON.stringify(written));
    return true;
  }

  /** Something was added to a game, so somebody has to look through it once more. */
  forget(game: string): void {
    // It was never there before. So whoever is looking through the game notices, in any window.
    this.write(game, newId());
  }

  private write(game: string, text: string): void {
    this.notKept.set(game, text);
    this.ask((shelf) => {
      // Even if there is no room for the new one, the old one must not count any more.
      shelf.removeItem(keyOf(game));
      shelf.setItem(keyOf(game), text);
      this.notKept.delete(game);
    });
  }

  private textOf(game: string): string | undefined {
    return this.ask((shelf) => shelf.getItem(keyOf(game))) ?? this.notKept.get(game);
  }

  /** The browser may have no room left, or not let anybody keep anything. */
  private ask<T>(work: (shelf: Shelf) => T): T | undefined {
    try {
      return this.shelf && work(this.shelf());
    } catch {
      return undefined;
    }
  }
}

/** What is known about a game, the way it is written. */
interface Written {
  /** The version of the app that has looked. */
  by: string;
  /** When it has looked, in milliseconds since 1970. */
  at: number;
  blunders: Omit<FoundBlunder, 'game'>[];
  opening?: FoundOpening;
}

/** Every game has a key of its own, so two windows never overwrite what the other one has found. */
const keyOf = (game: string): string => `freibauer.blunders.${game}`;

/** Whatever else is there, or was written in another way, counts as unknown. */
function read(text = ''): Written | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return isWritten(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

const isWritten = (value: unknown): value is Written =>
  isRecord(value) &&
  Array.isArray(value.blunders) &&
  value.blunders.every((one) => isRecord(one) && isTime(one.time) && isText(one.position)) &&
  (value.opening === undefined || isOpening(value.opening));

const isOpening = (value: unknown): value is FoundOpening =>
  isRecord(value) &&
  typeof value.moves === 'string' &&
  (value.chances === undefined || isNumber(value.chances));
