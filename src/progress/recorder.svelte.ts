import { progress } from '.';
import type { NewResult } from './result';

/** Records the results of a page, and knows whether they could be kept. */
export class Recorder {
  /** Whether there are results that could not be kept so far, from this page or an earlier one. */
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
}
