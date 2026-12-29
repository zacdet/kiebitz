import { progress } from '.';
import type { Attempt } from '../game/entry';
import type { NewResult } from './result';

/** Records what a player does on a page, and knows whether it could be kept. */
export class Recorder {
  /** Whether there is something that could not be kept so far, from this page or an earlier one. */
  notKept = $state(progress.notKept);

  constructor() {
    // The last result may still be being written.
    void progress.catchUp().then(() => (this.notKept = progress.notKept));
  }

  /** Nobody has to wait for this. The player goes on while the result is written. */
  async record(result: NewResult): Promise<void> {
    await progress.record(result);
    this.notKept = progress.notKept;
  }

  /** The same for an attempt at a blunder. It belongs to the game that this one comes from. */
  async recordAttempt(game: string, attempt: Attempt): Promise<void> {
    await progress.games.record(game, [attempt]);
    this.notKept = progress.notKept;
  }
}
