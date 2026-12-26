import { expect, test } from 'vitest';
import { lot } from './lot';

const lots = Array.from({ length: 10_000 }, (_, i) => lot(`round ${i}`));

test('the same text always draws the same lot, on every device', () => {
  // Calculated by another program. If it changes, an interrupted test goes on with another puzzle.
  expect(lot('round 1')).toBe(0.8306137113831937);
});

test('the lots are spread evenly from 0 to 1, even if the texts hardly differ', () => {
  const tenths = Array.from({ length: 10 }, (_, i) => lots.filter((lot) => ~~(lot * 10) === i));
  for (const tenth of tenths) expect(Math.abs(tenth.length - 1000)).toBeLessThan(120);
  // Nor does one lot say anything about the next one.
  const ups = lots.filter((lot, i) => lot > (lots[i - 1] ?? 0)).length;
  expect(Math.abs(ups - 5000)).toBeLessThan(150);
});
