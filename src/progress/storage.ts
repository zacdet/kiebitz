import type { KeptEntry } from '../game/entry';
import type { Result } from './result';

/** Where progress is kept. The browser and the Mac app each have a place of their own. */
export interface ProgressStorage {
  /** The id of this place, made up when it was first used. */
  device(): Promise<string>;
  /**
   * Every result that was added, in any order. Whoever has read some of them before says so, and
   * does not have to get those again: reading thousands of them takes a while.
   */
  read(known?: Ids): Promise<Kept[]>;
  /**
   * Adds results: all of them or none. If this fails, they may be there after all, for example
   * because only the answer came too late. One that is there already stays as it is, and that is no
   * mistake: another window may have added it, or an earlier try.
   */
  add(results: readonly Result[]): Promise<void>;
  /** The games lie next to the results, so that nobody has to wait for the other ones. */
  readonly games: GameStorage;
}

/** Where the entries of all games are kept. */
export interface GameStorage {
  /** Some of the entries that were added, in any order. */
  read(which: Which): Promise<Kept[]>;
  /**
   * All of them, in any order. They may come a few at a time, because there can be many megabytes
   * of them. One may come twice.
   */
  all(): AsyncIterable<Kept[]>;
  /** The ids of all entries. */
  ids(): Promise<Ids>;
  /**
   * Adds entries, just like results. If this fails, some of the games may be there and others not,
   * but of each of them all or nothing.
   */
  add(entries: readonly KeptEntry[]): Promise<void>;
}

/** The entries that have one of these values there: those of a game, or those of some kinds. */
export interface Which {
  field: 'game' | 'kind';
  values: readonly string[];
}

export function isAmong(entry: Partial<KeptEntry>, { field, values }: Which): boolean {
  return values.includes(entry[field]!);
}

/** What was added. Apart from the id, it may look different: other versions of the app add as well. */
export interface Kept {
  id: string;
}

/** Whether an id is among some, and how many they are. A map of what is kept can say that as well. */
export type Ids = Pick<ReadonlySet<string>, 'has' | 'size'>;
