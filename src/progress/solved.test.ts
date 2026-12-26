import { expect, test } from 'vitest';
import { countSolved } from './solved';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

test('counts what was solved today and in total', () => {
  const results = [
    { solved: true, time: at(24, 12).getTime() },
    { solved: true, time: at(25, 23, 59).getTime() },
    { solved: true, time: at(26, 0).getTime() },
    { solved: false, time: at(26, 9).getTime() },
    { solved: true, time: at(26, 18).getTime() },
  ];
  expect(countSolved(results, at(26, 20))).toEqual({ today: 2, total: 4 });
  expect(countSolved(results, at(27, 0)), 'at midnight a new day begins').toEqual({
    today: 0,
    total: 4,
  });
});
