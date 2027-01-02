import { expect, test } from 'vitest';
import { zoneWhereItIsLateMorning } from './daytime';

test('whenever the browser tests begin, it is late morning for them', () => {
  for (let hour = 0; hour < 24; hour++) {
    const now = new Date(Date.UTC(2027, 0, 2, hour, 59));
    const timeZone = zoneWhereItIsLateMorning(now);
    const clock = now.toLocaleTimeString('en-GB', { timeZone, timeStyle: 'short' });
    expect(clock, timeZone).toBe('11:59');
  }
});
