import { expect, test } from 'vitest';
import written from './cases.json';
import { kinds, knownIn, lineOf, type Case } from './cases.test-support';
import { examine } from './examine';

const cases = written as Case[];

test.each(cases)('$game: $about', (one) => {
  const examined = examine(lineOf(one), one.strength, knownIn(one));
  if ('ask' in examined) throw new Error('`pnpm blunder:cases` has not asked the engine yet');
  expect(examined.checked.isBlunder).toBe(one.isBlunder);
});

test('half of them are blunders, and there are some of every kind', () => {
  const { blunders, others } = kinds;
  const count = (about: string) => cases.filter((one) => one.about === about).length;
  const areBlunders = cases.filter(({ isBlunder }) => isBlunder);
  expect(cases.length).toBeGreaterThanOrEqual(60);
  expect(areBlunders).toHaveLength(cases.length / 2);
  expect(
    areBlunders.map(({ about }) => about).filter((about) => others.includes(about as never)),
  ).toEqual([]);
  for (const about of [...blunders, ...others]) expect(count(about), about).toBeGreaterThan(1);
  expect(new Set(cases.map(({ game }) => game)).size, 'each from another game').toBe(cases.length);
});
