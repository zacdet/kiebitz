const WEEK = 7 * 24 * 60 * 60 * 1000;

/** Whether `startWeek` was called with this key less than a week ago. */
export function isWithinWeek(key: string): boolean {
  return Date.now() - Number(localStorage.getItem(key)) < WEEK;
}

/** It takes a week from now until whatever belongs to this key may come again. */
export function startWeek(key: string): void {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    // Without room for that, it comes sooner.
  }
}
