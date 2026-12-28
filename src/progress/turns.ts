/** Does one thing after the other, so that none of them gets in the way of the one before. */
export class Turns {
  private last: Promise<unknown> = Promise.resolve();

  /** Does this as soon as everything before it is done or has failed. */
  inTurn<R>(work: () => Promise<R>): Promise<R> {
    const done = this.last.then(work, work);
    this.last = done;
    return done;
  }
}
