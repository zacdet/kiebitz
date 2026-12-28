import type { Dialogs } from './dialogs';
import type { Rest } from './rests';
import { Turns } from './turns';

/** What the Mac app does for the page in its window. */
export interface Shell extends Pick<Dialogs, 'save'> {
  /**
   * What is in a file of the data folder, from a position on: all of it, or at most so many
   * characters. Every character is one byte. A file that is not there is empty. Nothing, if the
   * file does not reach that far.
   */
  read(file: string, from: number, count?: number): Promise<string | undefined>;
  /**
   * All lines of such a file with at least one of these texts in them, one after the other. Whoever
   * looks for a little in a large file does not have to take in the rest of it.
   */
  find(file: string, texts: readonly string[]): Promise<string>;
  /**
   * Adds plain text to the end of a file and waits until it is on the disk. If something goes
   * wrong, a part of it may be there.
   */
  append(file: string, text: string): Promise<void>;
  /**
   * How the page rests in the Mac app. To go through a large file, it may need nothing else from
   * the app for many seconds. Like this, the app still knows that the page does not hang.
   */
  rest: Rest;
}

/**
 * What the page asks the Mac app for. mac/Freibauer/App.swift answers. The page does not ask about
 * links to websites: the app has to notice them itself and open them in the browser. The same goes
 * for a file that the player wants to pick, for which the page asks as it does on the website.
 */
export type Request =
  | { do: 'read'; file: string; from: number; count?: number }
  | { do: 'find'; file: string; texts: readonly string[] }
  | { do: 'append'; file: string; text: string }
  | { do: 'rest'; milliseconds: number }
  | { do: 'save'; name: string };

declare global {
  interface Window {
    /** Comes from WebKit and is only there in the Mac app. */
    webkit: { messageHandlers: { freibauer: { postMessage(request: Request): Promise<unknown> } } };
    /**
     * The Mac app calls this before it quits, and waits up to three seconds, or up to three more
     * after every request of the page. The answer is whether everything is written. If it is not,
     * the app asks the player before it quits.
     */
    beforeQuit?: () => Promise<boolean>;
    /**
     * Once the player has a place for the file that they save, the Mac app calls this for one piece
     * of it after the other, until there is none left. It needs four times as much memory as it
     * gets at once.
     */
    nextPieceOfFile?: () => Promise<string | undefined>;
  }
}

/** The Mac app this page is in. */
export const macApp: Shell = shellBehind((request) =>
  window.webkit.messageHandlers.freibauer.postMessage(request),
);

/** How long the page waits for the disk, in milliseconds. */
const PATIENCE = 10_000;

/** The Mac app behind the function that takes requests to it. */
export function shellBehind(ask: (request: Request) => Promise<unknown>): Shell {
  const saves = new Turns();
  return {
    read: async (file, from, count) =>
      (await inTime(ask({ do: 'read', file, from, count }))) as string | undefined,
    find: async (file, texts) => (await inTime(ask({ do: 'find', file, texts }))) as string,
    append: async (file, text) => void (await inTime(ask({ do: 'append', file, text }))),
    rest: async (milliseconds) => void (await inTime(ask({ do: 'rest', milliseconds }))),
    // Otherwise the pieces of the next file would come in between.
    save: (name, content) =>
      saves.inTurn(async () => {
        const pieces = content[Symbol.asyncIterator]();
        window.nextPieceOfFile = async () => (await pieces.next()).value;
        // Only the player knows how long the dialog takes.
        await ask({ do: 'save', name });
      }),
  };
}

/** The answer, or an error if there is none for too long. Otherwise all that follows would wait. */
async function inTime<T>(answer: Promise<T>): Promise<T> {
  let timer;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The Mac app does not answer')), PATIENCE);
  });
  try {
    return await Promise.race([answer, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}
