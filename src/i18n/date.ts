import type { Language } from './language.svelte';

const isDay = (date: string) => date.length === '2026-11-12'.length;

/**
 * The time of a date like 2026-11-12 or 2026-11-12T18:03:11Z, in milliseconds since 1970. A day
 * begins at midnight, wherever the player is.
 */
export const timeOf = (date: string): number => Date.parse(isDay(date) ? `${date}T00:00` : date);

/** Writes such a date the way people do, with the time of day as far as that is known. */
export type WriteDate = (date: string) => string;

/**
 * What writes dates in a language. To make it takes much longer than to use it, and it leaves more
 * behind in memory. So all rows of a list share one.
 */
export function dateWriter(language: Language): WriteDate {
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const withTime = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  return (date) => (isDay(date) ? day : withTime).format(timeOf(date));
}
