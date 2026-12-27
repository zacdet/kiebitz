import { expect, test } from 'vitest';
import { ago } from './ago';

/** Early in the morning, so that yesterday was only a few hours ago. */
const now = new Date(2026, 2, 30, 1);

test.each([
  [new Date(2026, 2, 30, 0, 30), 'heute', 'today'],
  [new Date(2026, 2, 29, 23), 'gestern', 'yesterday'],
  // The clocks went forward in between, so in many places this day had 23 hours.
  [new Date(2026, 2, 28, 0, 30), 'vorgestern', '2 days ago'],
  [new Date(2026, 2, 24, 23), 'vor 6 Tagen', '6 days ago'],
  [new Date(2026, 2, 23, 23), 'letzte Woche', 'last week'],
  [new Date(2026, 2, 9), 'vor 3 Wochen', '3 weeks ago'],
  [new Date(2026, 1, 20), 'letzten Monat', 'last month'],
  [new Date(2025, 9, 1), 'vor 6 Monaten', '6 months ago'],
  [new Date(2023, 9, 1), 'vor 2 Jahren', '2 years ago'],
  // From a device whose clock is ahead
  [new Date(2026, 3, 2), 'heute', 'today'],
])('says how long ago %s was', (time, german, english) => {
  expect(ago(time.getTime(), now, 'de')).toBe(german);
  expect(ago(time.getTime(), now, 'en')).toBe(english);
});
