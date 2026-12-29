/** How long a page waits for the storage at most, in milliseconds. */
const PATIENCE = 1000;

/** What the storage answers or, if it hangs, what to go on with. */
export const answerOr = <T>(answer: Promise<T>, otherwise: T): Promise<T> =>
  Promise.race([answer, new Promise<T>((done) => setTimeout(() => done(otherwise), PATIENCE))]);
