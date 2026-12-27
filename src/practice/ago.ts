import type { Language } from '../i18n/language.svelte';

/** How long ago something was, like "yesterday" or "3 weeks ago". Days count, and not hours. */
export function ago(time: number, now: Date, language: Language): string {
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.max(0, (day(now) - day(new Date(time))) / (24 * 60 * 60 * 1000));
  const [length, unit] =
    days < 7
      ? ([1, 'day'] as const)
      : days < 30
        ? ([7, 'week'] as const)
        : days < 365
          ? ([30, 'month'] as const)
          : ([365, 'year'] as const);
  const inWords = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  return inWords.format(-Math.floor(days / length), unit);
}
