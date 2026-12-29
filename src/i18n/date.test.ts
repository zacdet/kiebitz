import { afterEach, expect, test, vi } from 'vitest';
import { ago } from './ago';
import { dateWriter, timeOf } from './date';

afterEach(() => vi.unstubAllEnvs());

/** Like a browser, but with ordinary spaces. */
const spaced = (text: string) => text.replaceAll('\u202f', ' ');

for (const [zone, german, english] of [
  ['UTC', '12.11.2026, 18:03', 'Nov 12, 2026, 6:03 PM'],
  ['Europe/Berlin', '12.11.2026, 19:03', 'Nov 12, 2026, 7:03 PM'],
  ['America/Los_Angeles', '12.11.2026, 10:03', 'Nov 12, 2026, 10:03 AM'],
  ['Asia/Tokyo', '13.11.2026, 03:03', 'Nov 13, 2026, 3:03 AM'],
] as const) {
  test(`says when a game from a file was played, in ${zone}`, () => {
    vi.stubEnv('TZ', zone);
    const [inGerman, inEnglish] = [dateWriter('de'), dateWriter('en')];
    expect(spaced(inGerman('2026-11-12T18:03:11Z'))).toBe(german);
    expect(spaced(inEnglish('2026-11-12T18:03:11Z'))).toBe(english);
    // It is that day everywhere, and nobody knows more.
    expect(inGerman('2026-11-12')).toBe('12.11.2026');
    expect(inEnglish('2026-11-12')).toBe('Nov 12, 2026');
    expect(ago(timeOf('2026-11-12'), new Date(2026, 10, 13, 1), 'de')).toBe('gestern');
    expect(ago(timeOf('2026-11-12'), new Date(2026, 10, 12, 1), 'de')).toBe('heute');
  });
}
