const WEEK = 7 * 24 * 60 * 60 * 1000;

/** Whether `startWeek` was called with this key less than a week ago. */
export const isWithinWeek = (key: string): boolean => isRecent(Number(localStorage.getItem(key)));

/** Whether this was less than a week ago. */
export function isRecent(time: number): boolean {
  const since = Date.now() - time;
  // What lies in the future was written while the clock was wrong. It must not count until then.
  return since >= 0 && since < WEEK;
}

/** It takes a week from now until whatever belongs to this key may come again. */
export function startWeek(key: string): void {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    // Without room for that, it comes sooner.
  }
}
