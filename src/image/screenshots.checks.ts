/** For tests: how well the app has to read either half of the pictures. */
import { expect } from 'vitest';
import { judgeHalf, type Screenshot } from './screenshots.test-support';

const names = (shots: Screenshot[]) => shots.map(({ file }) => file).join(', ');

/** Some of them have no board, or two. The app has to be as good at those that have one. */
const withBoard = (shots: Screenshot[]) => shots.filter(({ fen }) => fen);

/** At least eight of ten come out right, and hardly ever does one go wrong without a word. */
export function readsWell(half: 'first' | 'second'): void {
  const { right, noticed, missed } = judgeHalf(half);
  const all = [...right, ...noticed, ...missed];
  for (const only of [(shots: Screenshot[]) => shots, withBoard]) {
    expect(only(all).length).toBeGreaterThanOrEqual(50);
    const share = only(right).length / only(all).length;
    expect(share, `Not right: ${names([...noticed, ...missed])}`).toBeGreaterThanOrEqual(0.8);
  }
  expect(missed.length / all.length, `Without a word: ${names(missed)}`).toBeLessThanOrEqual(0.02);
}
