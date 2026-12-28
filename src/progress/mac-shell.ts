import type { Dialogs } from './dialogs';

/** What the Mac app does for the page in its window. */
export interface Shell extends Dialogs {
  /**
   * What is in a file of the data folder, from a position on: all of it, or at most so many
   * characters. Every character is one byte. A file that is not there is empty. Nothing, if the
   * file does not reach that far.
   */
  read(file: string, from: number, count?: number): Promise<string | undefined>;
  /**
   * Adds plain text to the end of a file and waits until it is on the disk. If something goes
   * wrong, a part of it may be there.
   */
  append(file: string, text: string): Promise<void>;
}

/**
 * What the page asks the Mac app for. mac/Freibauer/App.swift answers. The page does not ask about
 * links to websites: the app has to notice them itself and open them in the browser.
 */
export type Request =
  | { do: 'read'; file: string; from: number; count?: number }
  | { do: 'append'; file: string; text: string }
  | { do: 'save'; name: string; content: string }
  | { do: 'choose' };

declare global {
  interface Window {
    /** Comes from WebKit and is only there in the Mac app. */
    webkit: { messageHandlers: { freibauer: { postMessage(request: Request): Promise<unknown> } } };
    /**
     * The Mac app calls this before it quits, and waits up to three seconds. The answer is whether
     * everything is written. If it is not, the app asks the player before it quits.
     */
    beforeQuit?: () => Promise<boolean>;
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
  return {
    read: async (file, from, count) =>
      (await inTime(ask({ do: 'read', file, from, count }))) as string | undefined,
    append: async (file, text) => void (await inTime(ask({ do: 'append', file, text }))),
    // Only the player knows how long a dialog takes.
    save: async (name, content) => void (await ask({ do: 'save', name, content })),
    choose: async () => (await ask({ do: 'choose' })) as string | undefined,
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
