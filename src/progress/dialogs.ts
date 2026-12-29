/** The dialogs in which the player puts a file away or picks one. */
export interface Dialogs {
  /**
   * Lets the player put a file away. It is no mistake if they decide against it. The content comes
   * piece by piece, because there may be many megabytes of it. Nobody takes the first one before
   * the file has a place: from then on, the app waits for it before it quits.
   */
  save(name: string, content: AsyncIterable<string>): Promise<void>;
  /**
   * The file the player picks. Nothing if they pick none. `accept` says which files they can take, as
   * for any field of a page. Without it, these are files with progress.
   */
  choose(accept?: string): Promise<Blob | undefined>;
}
