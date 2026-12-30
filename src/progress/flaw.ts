/** Why something cannot be read: it is damaged, or a newer version of the app has written it. */
export type Flaw = 'broken' | 'newer';

/** What is wrong with a version, if this app knows all of them up to this one. They count from 1. */
export function flawOfVersion(version: unknown, latest: number): Flaw | undefined {
  if (!isCount(version) || version === 0) return 'broken';
  return version > latest ? 'newer' : undefined;
}

/** What is in something of which nobody knows yet whether it is what it should be. */
export type Fields = Partial<Record<string, unknown>>;

export function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null;
}

export const isText = (value: unknown): value is string =>
  typeof value === 'string' && value !== '';
export const isNumber = (value: unknown): value is number => Number.isFinite(value);
export const isCount = (value: unknown): value is number =>
  isNumber(value) && Number.isInteger(value) && value >= 0;

const DAY = 24 * 60 * 60 * 1000;

/** What a date can hold, less one day: where the player is, it may be the day before or after. */
export const isTime = (value: unknown): value is number =>
  isNumber(value) && Math.abs(value) <= 8.64e15 - DAY;

/**
 * A day like 2026-11-12, or a moment like 2026-11-12T18:03:11Z. Some browsers would also take one
 * that is in no calendar, or that only begins like a date.
 */
export function isDate(value: unknown): value is string {
  if (!isText(value) || Number.isNaN(Date.parse(value))) return false;
  const moment = new Date(value).toISOString().replace('.000Z', 'Z');
  return value === moment || value === moment.slice(0, 10);
}
