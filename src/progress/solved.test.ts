import { afterEach, expect, test, vi } from 'vitest';
import { countSolved } from './solved';

afterEach(() => vi.unstubAllEnvs());

/** The clock on the wall, in December. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

// A computer that runs these tests is often set to UTC, where a wrong day would not be noticed.
for (const zone of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
  test(`counts what was solved today and in total, in ${zone}`, () => {
    vi.stubEnv('TZ', zone);
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    const results = [
      // The same day, but a month before
      { solved: true, time: new Date(2026, 10, 26, 12).getTime() },
      { solved: true, time: at(24, 12).getTime() },
      { solved: true, time: at(25, 23, 59).getTime() },
      { solved: true, time: at(26, 0).getTime() },
      { solved: false, time: at(26, 9).getTime() },
      { solved: true, time: at(26, 23, 59).getTime() },
    ];
    expect(countSolved(results, at(26, 20))).toEqual({ today: 2, total: 5 });
    expect(countSolved(results, at(27, 0))).toEqual({ today: 0, total: 5 });
  });
}
