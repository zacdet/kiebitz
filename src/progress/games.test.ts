import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import type { Entry, KeptEntry } from '../game/entry';
import { BrowserStorage } from './browser-storage';
import { Progress } from './progress';
import { everything, firstFileWithGames, played, text } from './storage.checks';

afterEach(() => void vi.restoreAllMocks());

/** The first game in the example, step by step. */
const game = played('g1');

const full = new Error('The disk is full');

test('a move that could not be written counts all the same, and is written with the next one', async () => {
  const storage = new BrowserStorage('full for a moment');
  const progress = new Progress(storage, noDialogs);
  await progress.games.record('one', game.slice(0, 2), 1);
  vi.spyOn(storage.games, 'add').mockRejectedValue(full);
  await progress.games.record('one', game.slice(2, 3), 2);
  expect(progress.notKept).toBe(true);
  expect(await kinds(progress)).toEqual(['beginning', 'move', 'move']);
  vi.mocked(storage.games.add).mockRestore();
  await progress.games.record('one', game.slice(3, 4), 3);
  expect(progress.notKept).toBe(false);
  const afterRestart = new Progress(storage, noDialogs);
  expect(await afterRestart.games.entriesOf('one')).toMatchObject(game.slice(0, 4));
});

test('whatever was played here is still there when nothing can be read any more', async () => {
  const storage = new BrowserStorage('lost its place');
  const progress = new Progress(storage, noDialogs);
  await progress.games.record('one', game.slice(0, 2), 1);
  const blocked = new Error('The storage is blocked');
  for (const access of ['read', 'add', 'ids'] as const) {
    vi.spyOn(storage.games, access).mockRejectedValue(blocked);
  }
  vi.spyOn(storage.games, 'all').mockImplementation(async function* () {
    throw blocked;
  });
  vi.spyOn(storage, 'device').mockRejectedValue(blocked);
  await progress.games.record('one', game.slice(2), 2);
  expect(await progress.games.entriesOf('one')).toMatchObject(game);
  expect(await progress.games.list()).toMatchObject([{ id: 'one', end: game.at(-1) }]);
  expect(progress.games.notRead, 'there may be more than these').toBe(true);
  // But nobody saves a file and believes that everything is in it.
  await expect(progress.save()).rejects.toThrow('blocked');
  vi.restoreAllMocks();
  await progress.games.list();
  expect(progress.games.notRead).toBe(false);
  expect(progress.notKept, 'whoever asks for games gives them another chance').toBe(false);
});

test('what comes next is after all that was known before, even if nothing can be read now', async () => {
  const storage = new BrowserStorage('silent for a moment');
  const [one, other] = [new Progress(storage, noDialogs), new Progress(storage, noDialogs)];
  await one.games.record('one', game.slice(0, 2), 1000);
  await other.games.entriesOf('one');
  await other.games.record('one', game.slice(2, 3), 2000);
  const known = await one.games.entriesOf('one');
  vi.spyOn(storage.games, 'read').mockRejectedValue(new Error('The storage is blocked'));
  expect(await one.games.entriesOf('one')).toHaveLength(2);
  // And the clock was put back.
  await one.games.record('one', game.slice(3, 4), 10);
  vi.restoreAllMocks();
  const next = (await one.games.entriesOf('one')).at(-1);
  expect(next).toMatchObject({ ...game[3], time: 2001, after: known[2]!.id.slice(0, 8) });
});

test('nobody who plays has to wait for the results, and the other way round', async () => {
  const storage = new BrowserStorage('busy');
  const progress = new Progress(storage, noDialogs);
  const never = new Promise<never>(() => {});
  const add = vi.spyOn(storage, 'add').mockReturnValue(never);
  void progress.record(solved, 1);
  await progress.games.record('one', game, 1);
  expect(await progress.games.entriesOf('one')).toHaveLength(game.length);
  expect(add).toHaveBeenCalled();

  const other = new BrowserStorage('busy with games');
  const second = new Progress(other, noDialogs);
  vi.spyOn(other.games, 'add').mockReturnValue(never);
  void second.games.record('one', game, 1);
  await second.record(solved, 1);
  expect(await second.results()).toHaveLength(1);
});

test('to catch up, both the results and the games have to be written', async () => {
  const storage = new BrowserStorage('catching up');
  const progress = new Progress(storage, noDialogs);
  const refusals = [vi.spyOn(storage, 'add'), vi.spyOn(storage.games, 'add')];
  for (const refusal of refusals) refusal.mockRejectedValue(full);
  await progress.record(solved, 1);
  await progress.games.record('one', game, 1);
  for (const refusal of refusals) {
    await progress.catchUp();
    expect(progress.notKept).toBe(true);
    refusal.mockRestore();
  }
  await progress.catchUp();
  expect(progress.notKept).toBe(false);
});

test('what could not be kept is in the file all the same, and only once', async () => {
  const storage = new BrowserStorage('no room');
  let file = '';
  const dialogs = {
    save: async (_: string, content: AsyncIterable<string>) => void (file = await text(content)),
    choose: async () => file,
  };
  const progress = new Progress(storage, dialogs);
  await progress.record(solved, 1);
  await progress.games.record('one', game.slice(0, 2), 1);
  // These are written, and only the answer is lost.
  loseAnswer(storage);
  loseAnswer(storage.games);
  await progress.record(solved, 2);
  await progress.games.record('one', game.slice(2, 3), 2);
  for (const place of [storage, storage.games]) vi.spyOn(place, 'add').mockRejectedValue(full);
  await progress.record(solved, 3);
  await progress.games.record('one', game.slice(3), 3);
  await progress.save();
  expect(JSON.parse(file).results).toHaveLength(3);
  expect(JSON.parse(file).entries).toHaveLength(game.length);

  const elsewhere = new Progress(new BrowserStorage('elsewhere'), dialogs);
  expect(await elsewhere.readIn()).toEqual({ results: 3, games: 1 });
  expect(await elsewhere.games.entriesOf('one')).toMatchObject(game);
  // As soon as there is room again, the same is here.
  vi.restoreAllMocks();
  await progress.catchUp();
  expect(await progress.readIn()).toEqual({ results: 0, games: 0 });
});

test('what is written while a file is being saved is in there as well', async () => {
  const storage = new BrowserStorage('room again');
  let file = '';
  const progress = new Progress(storage, {
    ...noDialogs,
    save: async (_, content) => void (file = await text(content)),
  });
  await progress.games.record('one', game.slice(0, 2), 1);
  vi.spyOn(storage.games, 'add').mockRejectedValue(full);
  await progress.games.record('one', game.slice(2), 2);
  const { all } = storage.games;
  vi.spyOn(storage.games, 'all').mockImplementation(async function* () {
    yield* all.call(storage.games);
    vi.mocked(storage.games.add).mockRestore();
    await progress.games.catchUp();
  });
  await progress.save();
  expect(progress.notKept).toBe(false);
  expect(JSON.parse(file).entries).toHaveLength(game.length);
});

test('whoever plays while a large file is read in does not wait for all of it', async () => {
  const { entries } = JSON.parse(firstFileWithGames);
  const many: KeptEntry[] = Array.from({ length: 100 }, (_, i) =>
    entries.map((entry: KeptEntry) => ({
      ...entry,
      id: `${entry.id} ${i}`,
      game: `${entry.game} ${i}`,
    })),
  ).flat();
  const storage = new BrowserStorage('large file');
  const { games } = new Progress(storage, noDialogs);
  let isDone = false;
  const reading = games.add(many).finally(() => (isDone = true));
  await games.record('one', game, 1);
  expect(await games.entriesOf('one')).toHaveLength(game.length);
  expect(isDone).toBe(false);
  // Of every game that is there by now, all of it is.
  const kept = Map.groupBy((await everything(storage.games)) as KeptEntry[], ({ game }) => game);
  expect(kept.size).toBeGreaterThan(1);
  for (const [id, entries] of kept) {
    expect(entries).toHaveLength(id.startsWith('g2') ? 3 : game.length);
  }
  expect(await reading).toBe(200);
  expect(await games.list()).toHaveLength(201);
});

test('to catch up, a file that is being read in has to be there as well', async () => {
  const storage = new BrowserStorage('catching up with a file');
  const progress = new Progress(storage, { ...noDialogs, choose: async () => firstFileWithGames });
  await new Promise<void>((begin) => void progress.readIn(begin));
  await progress.catchUp();
  expect(await everything(storage.games)).toHaveLength(
    JSON.parse(firstFileWithGames).entries.length,
  );
});

test('a step that could not be read later is refused', async () => {
  const storage = new BrowserStorage('invalid');
  const { games } = new Progress(storage, noDialogs);
  const move = { kind: 'move', move: 'f2f3', duration: NaN } as Entry;
  await expect(games.record('one', [game[0]!, move])).rejects.toThrow('not an entry');
  // Nobody has asked for this game, so nobody knows what this comes after.
  await expect(games.record('one', [game[1]!])).rejects.toThrow('not an entry');
  expect(await everything(storage.games)).toEqual([]);
});

const kinds = async ({ games }: Progress) => (await games.entriesOf('one')).map(({ kind }) => kind);

/** What comes next is written, but nobody hears of it. */
function loseAnswer<T>(storage: { add(kept: readonly T[]): Promise<void> }): void {
  const { add } = storage;
  vi.spyOn(storage, 'add').mockImplementationOnce(async (kept) => {
    await add.call(storage, kept);
    throw full;
  });
}

const solved = {
  kind: 'free',
  puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 8123,
} as const;

const noDialogs = {
  save: async (_: string, content: AsyncIterable<string>) => void (await text(content)),
  choose: async () => undefined,
};
