import { expect, test } from 'vitest';
import { judgeHalf, type Screenshot } from './screenshots.test-support';

// With these pictures, the recogniser was set up. How good it is, the second half says.
test('reads at least eight of ten pictures, and hardly ever goes wrong without a word', () => {
  const { right, noticed, missed } = judgeHalf('first');
  const all = [...right, ...noticed, ...missed];
  const names = (shots: Screenshot[]) => shots.map(({ file }) => file).join(', ');
  // Some of them have no board, or two. It has to be as good at those that have one.
  const withBoard = (shots: Screenshot[]) => shots.filter(({ fen }) => fen);
  for (const only of [(shots: Screenshot[]) => shots, withBoard]) {
    expect(only(all).length).toBeGreaterThanOrEqual(50);
    const share = only(right).length / only(all).length;
    expect(share, `Not right: ${names([...noticed, ...missed])}`).toBeGreaterThanOrEqual(0.8);
  }
  expect(missed.length / all.length, `Without a word: ${names(missed)}`).toBeLessThanOrEqual(0.02);
}, 300_000);
