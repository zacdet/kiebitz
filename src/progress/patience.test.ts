import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { answerOr } from './patience';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const answerAfter = (time: number) =>
  new Promise<string>((done) => setTimeout(() => done('from the storage'), time));

test('whoever asks the storage waits for a second, and then goes on without it', async () => {
  const [soon, late] = [
    answerOr(answerAfter(999), 'nothing'),
    answerOr(answerAfter(1001), 'nothing'),
  ];
  await vi.advanceTimersByTimeAsync(1000);
  expect(await soon).toBe('from the storage');
  expect(await late).toBe('nothing');
});
