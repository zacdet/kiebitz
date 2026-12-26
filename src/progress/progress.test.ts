import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { BrowserStorage } from './browser-storage';
import { Progress } from './progress';
import type { NewResult } from './result';

const solved: NewResult = {
  kind: 'free',
  puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 8123,
};

test('a result that could not be read later is refused', async () => {
  const progress = new Progress(new BrowserStorage('invalid'), noDialogs);
  await expect(progress.record({ ...solved, duration: NaN })).rejects.toThrow('not a result');
  expect(await progress.results()).toEqual([]);
});

test('a saved file has the day in its name', async () => {
  const saved: [string, string][] = [];
  const save = async (name: string, content: string) => void saved.push([name, content]);
  const progress = new Progress(new BrowserStorage('name'), { ...noDialogs, save });
  await progress.record(solved);
  await progress.save(new Date(2027, 0, 5, 23, 59));
  expect(saved.map(([name]) => name)).toEqual(['freibauer-2027-01-05.json']);
});

const noDialogs = { save: async () => {}, choose: async () => undefined };
