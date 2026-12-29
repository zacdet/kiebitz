import { afterEach, expect, test, vi } from 'vitest';
import { attempt, DAY } from '../practice/results.test-support';
import { isResult } from '../progress/result';
import { ago } from './ago';

afterEach(() => vi.unstubAllEnvs());

// A computer that runs these tests is often set to UTC, where a wrong day would not be noticed.
for (const zone of ['UTC', 'Europe/Berlin', 'America/Los_Angeles', 'Asia/Tokyo']) {
  test(`says how long ago something was, in ${zone}`, () => {
    vi.stubEnv('TZ', zone);
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    // Early in the morning, so that yesterday was only a few hours ago.
    const now = new Date(2026, 2, 30, 1);
    for (const [time, german, english] of [
      [new Date(2026, 2, 30, 0, 30), 'heute', 'today'],
      [new Date(2026, 2, 29, 23), 'gestern', 'yesterday'],
      // The clocks went forward in between, so in many places this day had 23 hours.
      [new Date(2026, 2, 28, 0, 30), 'vorgestern', '2 days ago'],
      [new Date(2026, 2, 24, 23), 'vor 6 Tagen', '6 days ago'],
      // From here on, it is not "last week": that would be the one before this in the calendar.
      [new Date(2026, 2, 23, 23), 'vor 1 Woche', '1 week ago'],
      [new Date(2026, 2, 9), 'vor 3 Wochen', '3 weeks ago'],
      [new Date(2026, 1, 20), 'vor 1 Monat', '1 month ago'],
      [new Date(2025, 9, 1), 'vor 6 Monaten', '6 months ago'],
      [new Date(2025, 2, 1), 'vor 1 Jahr', '1 year ago'],
      [new Date(2023, 9, 1), 'vor 2 Jahren', '2 years ago'],
      // From a device whose clock is ahead
      [new Date(2026, 3, 2), 'heute', 'today'],
    ] as const) {
      expect(ago(time.getTime(), now, 'de'), `${time}`).toBe(german);
      expect(ago(time.getTime(), now, 'en'), `${time}`).toBe(english);
    }
  });
}

test('there is something to say about every time that a result can have, however wrong it is', () => {
  // The first moment a date can hold is on a day that has begun before it.
  vi.stubEnv('TZ', 'America/Los_Angeles');
  const result = { ...attempt('a', true, 0), device: 'any' };
  const latest = [8.64e15, 8.64e15 - DAY / 2, 8.64e15 - DAY];
  const possible = [...latest, ...latest.map((time) => -time)].filter((time) =>
    isResult({ ...result, time }),
  );
  expect(possible).not.toEqual([]);
  for (const time of possible) expect(ago(time, new Date(), 'en')).toMatch(/^today$| years ago$/);
});
