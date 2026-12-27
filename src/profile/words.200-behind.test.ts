import { expect, test } from 'vitest';
import { patience, sharesWhenBehind } from './simulated-profile';

test('an area that is 200 points behind is a weakness, and no other one is', patience, () => {
  const { weakness, others } = sharesWhenBehind(200, 2);
  expect(weakness).toBeGreaterThanOrEqual(0.95);
  expect(others.weakness).toBeLessThanOrEqual(0.02);
  // They are only better than the weak one, which is no strength.
  expect(others.strength).toBeLessThanOrEqual(0.15);
});
