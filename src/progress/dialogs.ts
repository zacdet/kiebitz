/** The dialogs in which the player puts a file away or picks one. */
export interface Dialogs {
  /**
   * Lets the player put a file away. It is no mistake if they decide against it. The content comes
   * piece by piece, because there may be many megabytes of it. Nobody takes the first one before
   * the file has a place: from then on, the app waits for it before it quits.
   */
  save(name: string, content: AsyncIterable<string>): Promise<void>;
  /** What is in the file the player picks. Nothing if they pick none. */
  choose(): Promise<string | undefined>;
}
