import type { Result } from './result';

/** Where progress is kept. The browser and the Mac app each have a place of their own. */
export interface ProgressStorage {
  /** The id of this place, made up when it was first used. */
  device(): Promise<string>;
  /**
   * Everything that was added, in any order. Whoever has read some of it before says so, and does
   * not have to get that again: reading thousands of entries takes a while.
   */
  read(known?: Ids): Promise<Entry[]>;
  /**
   * Adds results: all of them or none. If this fails, they may be there after all, for example
   * because only the answer came too late. One that is there already stays as it is, and that is no
   * mistake: another window may have added it, or an earlier try.
   */
  add(results: readonly Result[]): Promise<void>;
}

/** What was added. Apart from the id, it may look different: other versions of the app add as well. */
export interface Entry {
  id: string;
}

/** Whether an id is among some, and how many they are. A map of the entries can say that as well. */
export type Ids = Pick<ReadonlySet<string>, 'has' | 'size'>;
