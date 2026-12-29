import type { Language } from './language.svelte';

const isDay = (date: string) => date.length === '2026-11-12'.length;

/**
 * The time of a date like 2026-11-12 or 2026-11-12T18:03:11Z, in milliseconds since 1970. A day
 * begins at midnight, wherever the player is.
 */
export const timeOf = (date: string): number => Date.parse(isDay(date) ? `${date}T00:00` : date);

/** Such a date the way people write it, with the time of day as far as that is known. */
export const describeDate = (date: string, language: Language): string =>
  new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    ...(!isDay(date) && { timeStyle: 'short' }),
  }).format(timeOf(date));
