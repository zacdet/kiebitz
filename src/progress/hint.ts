const WEEK = 7 * 24 * 60 * 60 * 1000;

/** When the player last thought of saving: because of a reminder, or without one. */
const KEY = 'freibauer.saving';

/**
 * What the website has to say about progress, if anything: `save` it, because the browser may
 * delete it, or `readIn` what there is in the browser, because the Dock starts without any.
 */
export async function hint(hasProgress: boolean): Promise<'save' | 'readIn' | undefined> {
  if (!hasProgress) return inDock() ? 'readIn' : undefined;
  if (Date.now() - Number(localStorage.getItem(KEY)) < WEEK) return undefined;
  if (await lastingStorage()) return undefined;
  remindInAWeek();
  return 'save';
}

/** The player knows about saving for now. */
export function remindInAWeek(): void {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Without room for that, the next reminder comes sooner.
  }
}

/** Safari gives the website a storage of its own there, apart from the one in the browser. */
const inDock = () => matchMedia('(display-mode: standalone)').matches;

/**
 * Asks the browser to keep everything until the player deletes it. Some browsers pass the question
 * on to the player, so it has to wait until there is something to keep.
 */
async function lastingStorage(): Promise<boolean> {
  try {
    return await navigator.storage.persist();
  } catch {
    // This one cannot even be asked.
    return false;
  }
}
