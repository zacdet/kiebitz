import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import { BrowserStorage } from './browser-storage';
import { Progress } from './progress';
import type { NewResult } from './result';

afterEach(() => vi.unstubAllEnvs());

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

test('whoever asks waits for everything that is being recorded, not only for the latest', async () => {
  const storage = new BrowserStorage('several');
  const add = storage.add.bind(storage);
  const delays = [50, 0];
  storage.add = async (results) => {
    await new Promise((resolve) => setTimeout(resolve, delays.shift()));
    await add(results);
  };
  const progress = new Progress(storage, noDialogs);
  void progress.record(solved, 1);
  void progress.record(solved, 2);
  expect((await progress.results()).map(({ time }) => time)).toEqual([1, 2]);
});

test('a result that cannot be kept does not get in the way of the others', async () => {
  const storage = new BrowserStorage('full');
  const progress = new Progress(storage, noDialogs);
  await progress.record(solved, 1);
  vi.spyOn(storage, 'add').mockRejectedValue(new Error('The disk is full'));
  const refused = expect(progress.record(solved, 2)).rejects.toThrow('The disk is full');
  expect(await progress.results()).toHaveLength(1);
  await refused;
});

test('a saved file has the day in its name', async () => {
  // Where it is still the day before in UTC
  vi.stubEnv('TZ', 'Asia/Tokyo');
  const saved: [string, string][] = [];
  const save = async (name: string, content: string) => void saved.push([name, content]);
  const progress = new Progress(new BrowserStorage('name'), { ...noDialogs, save });
  await progress.record(solved);
  await progress.save(new Date(2027, 0, 5, 0, 30));
  expect(saved.map(([name]) => name)).toEqual(['freibauer-2027-01-05.json']);
});

const noDialogs = { save: async () => {}, choose: async () => undefined };
