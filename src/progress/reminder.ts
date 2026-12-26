const WEEK = 7 * 24 * 60 * 60 * 1000;

/** When the player last thought of saving: because of a reminder, or without one. */
const KEY = 'freibauer.saving';

/**
 * What to remind the player of now, if anything: to `save` progress, because the browser may delete
 * it, or to `readIn` what there is in the browser, because the Dock starts without any. The one
 * about saving counts as given, so the next comes in a week.
 */
export async function takeReminder(hasProgress: boolean): Promise<'save' | 'readIn' | undefined> {
  if (!hasProgress) return inDock() ? 'readIn' : undefined;
  if (Date.now() - Number(localStorage.getItem(KEY)) < WEEK) return undefined;
  if (await isLasting()) return undefined;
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

/** Whether the browser keeps everything until the player deletes it, as `BrowserStorage` has asked. */
async function isLasting(): Promise<boolean> {
  try {
    return await navigator.storage.persisted();
  } catch {
    // This one cannot even be asked.
    return false;
  }
}
