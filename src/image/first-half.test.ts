import { expect, test } from 'vitest';
import { judgeHalf } from './screenshots.test-support';

// With these pictures, the recogniser was set up. How good it is, the second half says.
test('reads at least eight of ten pictures, and hardly ever goes wrong without a word', () => {
  const { right, noticed, missed } = judgeHalf('first');
  const count = right.length + noticed.length + missed.length;
  expect(count).toBeGreaterThanOrEqual(50);
  expect(right.length / count, `Wrong: ${[...noticed, ...missed]}`).toBeGreaterThanOrEqual(0.8);
  expect(missed.length / count, `Without a word: ${missed}`).toBeLessThanOrEqual(0.02);
}, 300_000);
