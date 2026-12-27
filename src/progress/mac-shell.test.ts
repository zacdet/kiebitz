import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { shellBehind } from './mac-shell';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test('if the Mac app never answers, reading and writing fail after ten seconds', async () => {
  const shell = shellBehind(() => new Promise(() => {}));
  const outcomes: string[] = [];
  shell.read('progress.jsonl', 0).catch(() => outcomes.push('not read'));
  shell.append('progress.jsonl', 'text').catch(() => outcomes.push('not written'));
  await vi.advanceTimersByTimeAsync(9_999);
  expect(outcomes).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(outcomes).toEqual(['not read', 'not written']);
});

test('the player may leave a dialog open for as long as they like', async () => {
  const shell = shellBehind(
    ({ do: what }) => new Promise((resolve) => setTimeout(resolve, 3_600_000, what)),
  );
  const outcomes: unknown[] = [];
  shell.save('freibauer.json', '{}').then(() => outcomes.push('saved'));
  shell.choose().then((content) => outcomes.push(content));
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(outcomes).toEqual(['saved', 'choose']);
});

test('once there is an answer, nothing waits any more', async () => {
  const shell = shellBehind(async () => 'answer');
  expect(await shell.read('progress.jsonl', 0)).toBe('answer');
  expect(vi.getTimerCount()).toBe(0);
});
