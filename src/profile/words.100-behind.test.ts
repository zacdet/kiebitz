import { expect, test } from 'vitest';
import { patience, sharesWhenBehind } from './simulated-profile';

test('an area that is 100 points behind is a weakness more often than not', patience, () => {
  const { weakness, others } = sharesWhenBehind(100, 3);
  expect(weakness).toBeGreaterThanOrEqual(0.55);
  expect(others.weakness).toBeLessThanOrEqual(0.02);
  // They are only better than the weak one, which is no strength.
  expect(others.strength).toBeLessThanOrEqual(0.15);
});
