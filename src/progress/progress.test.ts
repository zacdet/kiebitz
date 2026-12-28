import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import { BrowserStorage } from './browser-storage';
import { Progress } from './progress';
import type { NewResult, Result } from './result';
import { firstFile, text } from './storage.checks';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const solved: NewResult = {
  kind: 'free',
  puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 8123,
};

test('a result that could not be read later is refused', async () => {
  const storage = new BrowserStorage('invalid');
  const progress = new Progress(storage, noDialogs);
  await expect(progress.record({ ...solved, duration: NaN })).rejects.toThrow('not a result');
  expect(await progress.results()).toEqual([]);
  expect(await storage.read()).toEqual([]);
});

test('a result can say what the wrong move was, but only in a way that can be read later', async () => {
  const progress = new Progress(new BrowserStorage('wrong move'), noDialogs);
  const wrongMove = { ply: 3, move: 'b2f6' };
  const failed = { ...solved, solved: false, wrongMove };
  await progress.record(failed);
  expect(await progress.results()).toMatchObject([{ solved: false, wrongMove }]);
  for (const broken of [{ ...wrongMove, ply: -1 }, { ...wrongMove, move: '' }, 'b2f6']) {
    const result = { ...failed, wrongMove: broken } as NewResult;
    await expect(progress.record(result), JSON.stringify(broken)).rejects.toThrow('not a result');
  }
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
  expect(times(await progress.results())).toEqual([1, 2]);
});

test('nothing counts as not kept while it is still being written', async () => {
  const storage = new BrowserStorage('no hurry');
  const progress = new Progress(storage, noDialogs);
  let meanwhile: boolean | undefined;
  vi.spyOn(storage, 'add').mockImplementationOnce(async () => void (meanwhile = progress.notKept));
  await progress.record(solved);
  expect(meanwhile).toBe(false);
});

test('a result that could not be written is written with the next one', async () => {
  const storage = new BrowserStorage('full for a moment');
  const progress = new Progress(storage, noDialogs);
  vi.spyOn(storage, 'add').mockRejectedValueOnce(new Error('The disk is full'));
  await progress.record(solved, 1);
  expect(progress.notKept).toBe(true);
  await progress.record(solved, 2);
  expect(progress.notKept).toBe(false);
  expect(await storage.read()).toHaveLength(2);
  expect(times(await progress.results())).toEqual([1, 2]);
});

test('whoever asks for the results gives another chance to what could not be written', async () => {
  const storage = new BrowserStorage('blocked for a moment');
  const progress = new Progress(storage, noDialogs);
  vi.spyOn(storage, 'device').mockRejectedValueOnce(new Error('The storage is blocked'));
  await progress.record(solved, 1);
  expect(progress.notKept).toBe(true);
  expect(times(await progress.results())).toEqual([1]);
  expect(progress.notKept).toBe(false);
});

test('what still cannot be written does not get in the way of the rest', async () => {
  const storage = new BrowserStorage('full');
  const progress = new Progress(storage, noDialogs);
  await progress.record(solved, 1);
  vi.spyOn(storage, 'add').mockRejectedValue(new Error('The disk is full'));
  await progress.record(solved, 2);
  expect(times(await progress.results())).toEqual([1]);
  expect(progress.notKept).toBe(true);
});

test('what cannot be kept still counts until the app starts again', async () => {
  const storage = new BrowserStorage('no room');
  const progress = new Progress(storage, noDialogs);
  await progress.record(solved, 1);
  await progress.record(solved, 3);
  vi.spyOn(storage, 'add').mockRejectedValue(new Error('The disk is full'));
  await progress.record(solved, 4);
  await progress.record(solved, 2);
  expect(times(await progress.resultsKeptOrNot())).toEqual([1, 2, 3, 4]);
  expect(times(await progress.results())).toEqual([1, 3]);
});

test('whatever is known here still counts when nothing can be read any more', async () => {
  const storage = new BrowserStorage('lost its place');
  const otherWindow = new Progress(storage, noDialogs);
  await otherWindow.record(solved, 1);
  const progress = new Progress(storage, noDialogs);
  expect(times(await progress.resultsKeptOrNot())).toEqual([1]);
  // One that is written but never read again, and one that cannot even be written
  await progress.record(solved, 2);
  const blocked = new Error('The storage is blocked');
  for (const access of ['device', 'read', 'add'] as const) {
    vi.spyOn(storage, access).mockRejectedValue(blocked);
  }
  await progress.record(solved, 3);
  expect(times(await progress.resultsKeptOrNot())).toEqual([1, 2, 3]);
  await expect(progress.results()).rejects.toThrow(blocked);
});

test('what is recorded here counts, whatever the storage refuses, and whenever', async () => {
  const troubles = [[], ['read'], ['add'], ['read', 'add']] as const;
  const courses = troubles.flatMap((a) =>
    troubles.flatMap((b) => troubles.map((c) => [a, b, c] as const)),
  );
  for (const [first, second, asked] of courses) {
    const course = JSON.stringify([first, second, asked]);
    const storage = new BrowserStorage(course);
    const progress = new Progress(storage, noDialogs);
    const during = async <T>(trouble: (typeof troubles)[number], work: () => Promise<T>) => {
      const refusals = trouble.map((access) =>
        vi.spyOn(storage, access).mockRejectedValue(new Error(`No ${access}`)),
      );
      const done = await work();
      for (const refusal of refusals) refusal.mockRestore();
      return done;
    };
    await during(first, () => progress.record(solved, 1));
    await during(second, () => progress.record(solved, 2));
    const results = await during(asked, () => progress.resultsKeptOrNot());
    expect(times(results), course).toEqual([1, 2]);
  }
});

test('what only a newer version can read does not count, whether the rest can be kept or not', async () => {
  const storage = new BrowserStorage('newer');
  await storage.add([{ id: 'b1', version: 2, solved: 'twice' }] as unknown as Result[]);
  const progress = new Progress(storage, noDialogs);
  vi.spyOn(storage, 'add').mockRejectedValue(new Error('The disk is full'));
  await progress.record(solved, 1);
  expect(times(await progress.resultsKeptOrNot())).toEqual([1]);
});

test('a result counts once, even if it was written and only the answer was lost', async () => {
  const storage = new BrowserStorage('no answer');
  const progress = new Progress(storage, noDialogs);
  const add = vi.spyOn(storage, 'add').mockImplementation(async (results) => {
    await BrowserStorage.prototype.add.call(storage, results);
    throw new Error('No answer');
  });
  await progress.record(solved, 1);
  expect(progress.notKept).toBe(true);
  expect(times(await progress.resultsKeptOrNot())).toEqual([1]);
  expect(progress.notKept).toBe(true);
  add.mockRestore();
  expect(times(await progress.results())).toEqual([1]);
});

test('whoever asks while a file is being read in gets its results as well', async () => {
  const storage = new BrowserStorage('reading in');
  const progress = new Progress(storage, {
    ...noDialogs,
    choose: async () => new Blob([firstFile]),
  });
  const answers: Promise<Result[]>[] = [];
  // First it looks up what is there already, then it adds the rest.
  vi.spyOn(storage, 'read').mockImplementationOnce(() => {
    answers.push(progress.results());
    return BrowserStorage.prototype.read.call(storage);
  });
  vi.spyOn(storage, 'add').mockImplementationOnce((results) => {
    answers.push(progress.results());
    return BrowserStorage.prototype.add.call(storage, results);
  });
  await progress.readIn();
  const { results } = JSON.parse(firstFile);
  expect(await Promise.all(answers)).toEqual([results, results]);
});

test('nobody has to wait while the player is still choosing a file', async () => {
  const choose = () => new Promise<undefined>(() => {});
  const progress = new Progress(new BrowserStorage('choosing'), { ...noDialogs, choose });
  void progress.readIn();
  await progress.record(solved, 1);
  expect(times(await progress.results())).toEqual([1]);
});

test('if the results from a file cannot be written, later ones still are', async () => {
  const storage = new BrowserStorage('full for a file');
  const progress = new Progress(storage, {
    ...noDialogs,
    choose: async () => new Blob([firstFile]),
  });
  vi.spyOn(storage, 'add').mockRejectedValueOnce(new Error('The disk is full'));
  await expect(progress.readIn()).rejects.toThrow('The disk is full');
  await progress.record(solved, 1);
  expect(times(await progress.results())).toEqual([1]);
});

test('if only a little is new, the rest is not read again', async () => {
  const storage = new BrowserStorage('once');
  const progress = new Progress(storage, noDialogs);
  await progress.record(solved, 1);
  await progress.record(solved, 2);
  expect(times(await progress.results())).toEqual([1, 2]);
  const otherWindow = new Progress(storage, noDialogs);
  await otherWindow.record(solved, 3);

  const read = vi.spyOn(IDBObjectStore.prototype, 'getAll');
  const get = vi.spyOn(IDBObjectStore.prototype, 'get');
  expect(times(await progress.results())).toEqual([1, 2, 3]);
  expect(times(await progress.results())).toEqual([1, 2, 3]);
  expect(read).not.toHaveBeenCalled();
  expect(get).toHaveBeenCalledTimes(1);
});

test('if a lot is new, everything is read at once', async () => {
  const progress = new Progress(new BrowserStorage('a lot'), {
    ...noDialogs,
    choose: async () => new Blob([firstFile]),
  });
  await progress.record(solved, 1);
  expect(await progress.results()).toHaveLength(1);
  expect(await progress.readIn()).toEqual({ results: 5, games: 0 });

  const read = vi.spyOn(IDBObjectStore.prototype, 'getAll');
  const get = vi.spyOn(IDBObjectStore.prototype, 'get');
  expect(await progress.results()).toHaveLength(6);
  expect(read).toHaveBeenCalledTimes(1);
  expect(get).not.toHaveBeenCalled();
});

test('a storage may ignore what is known already', async () => {
  const storage = new BrowserStorage('simple');
  const read = storage.read.bind(storage);
  storage.read = () => read();
  const progress = new Progress(storage, noDialogs);
  await progress.record(solved, 1);
  expect(times(await progress.results())).toEqual([1]);
  await progress.record(solved, 2);
  expect(times(await progress.results())).toEqual([1, 2]);
});

test('what the storage has lost can be read in again', async () => {
  const storage = new BrowserStorage('lost');
  const progress = new Progress(storage, {
    ...noDialogs,
    choose: async () => new Blob([firstFile]),
  });
  await progress.readIn();
  const { results } = JSON.parse(firstFile);
  expect(await progress.results()).toEqual(results);
  await new Promise((resolve) => (indexedDB.deleteDatabase('lost').onsuccess = resolve));
  expect(await progress.readIn()).toEqual({ results: results.length, games: 0 });
  expect(await storage.read()).toHaveLength(results.length);
});

test('a saved file has the day in its name', async () => {
  vi.stubEnv('TZ', 'Asia/Tokyo');
  const halfPastMidnight = new Date(2027, 0, 5, 0, 30);
  expect(halfPastMidnight.toISOString()).toContain('2027-01-04');
  const saved: string[] = [];
  const save = async (name: string) => void saved.push(name);
  const progress = new Progress(new BrowserStorage('name'), { ...noDialogs, save });
  await progress.record(solved);
  await progress.save(halfPastMidnight);
  expect(saved).toEqual(['freibauer-2027-01-05.json']);
});

test('if nothing can be read, the player hears so before they choose a place for a file', async () => {
  const storage = new BrowserStorage('unreadable');
  const save = vi.fn(async () => {});
  const progress = new Progress(storage, { ...noDialogs, save });
  vi.spyOn(storage, 'read').mockRejectedValue(new Error('The storage is blocked'));
  await expect(progress.save()).rejects.toThrow('blocked');
  expect(save).not.toHaveBeenCalled();
});

test('to catch up, a file that is being saved has to be there as well, but nobody has to decide', async () => {
  const [dialog, place, room] = [1, 2, 3].map(() => Promise.withResolvers<void>());
  let isSaved = false;
  const save = async (_: string, content: AsyncIterable<string>) => {
    dialog!.resolve();
    await place!.promise;
    await text(content);
    await room!.promise;
    isSaved = true;
  };
  const progress = new Progress(new BrowserStorage('saving'), { ...noDialogs, save });
  const saving = progress.save();
  await dialog!.promise;
  await progress.catchUp();
  place!.resolve();
  await new Promise((resolve) => setTimeout(resolve, 20));
  const caughtUp = progress.catchUp().then(() => isSaved);
  await new Promise((resolve) => setTimeout(resolve, 20));
  room!.resolve();
  expect(await caughtUp).toBe(true);
  await saving;
});

test('a file that could not be saved keeps nobody from catching up', async () => {
  const save = async (_: string, content: AsyncIterable<string>) => {
    await text(content);
    throw new Error('The disk is full');
  };
  const progress = new Progress(new BrowserStorage('not saved'), { ...noDialogs, save });
  await expect(progress.save()).rejects.toThrow('full');
  await progress.catchUp();
});

const times = (results: Pick<Result, 'time'>[]) => results.map(({ time }) => time);

const noDialogs = { save: async () => {}, choose: async () => undefined };
