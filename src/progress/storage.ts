import type { Result } from './result';

/** Where progress is kept. The browser and the Mac app each have a place of their own. */
export interface ProgressStorage {
  /** The id of this place, made up when it was first used. */
  device(): Promise<string>;
  /** Everything that was added, in any order. It may come from another version of the app. */
  read(): Promise<unknown[]>;
  /**
   * Adds results: all of them or, if something goes wrong, none. One that is there already stays
   * as it is, and that is no mistake: another window may have added it.
   */
  add(results: readonly Result[]): Promise<void>;
}
