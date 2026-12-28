import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import type { Entry, KeptEntry } from '../game/entry';
import { BrowserStorage } from './browser-storage';
import { Progress } from './progress';
import { firstFileWithGames } from './storage.checks';

afterEach(() => void vi.restoreAllMocks());

/** The first game in the example, step by step. */
const game: Entry[] = JSON.parse(firstFileWithGames)
  .entries.filter((entry: KeptEntry) => entry.game === 'g1')
  .map(({ version, id, game, device, time, ...entry }: KeptEntry) => entry);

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
  for (const access of ['read', 'add', 'ids'] as const) {
    vi.spyOn(storage.games, access).mockRejectedValue(new Error('The storage is blocked'));
  }
  vi.spyOn(storage, 'device').mockRejectedValue(new Error('The storage is blocked'));
  await progress.games.record('one', game.slice(2), 2);
  expect(await progress.games.entriesOf('one')).toMatchObject(game);
  expect(await progress.games.list()).toMatchObject([{ id: 'one', end: game.at(-1) }]);
  // But nobody saves a file and believes that everything is in it.
  await expect(progress.save()).rejects.toThrow('blocked');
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

test('a step that could not be read later is refused', async () => {
  const storage = new BrowserStorage('invalid');
  const { games } = new Progress(storage, noDialogs);
  const move = { kind: 'move', move: 'f2f3', duration: NaN } as Entry;
  await expect(games.record('one', [game[0]!, move])).rejects.toThrow('not an entry');
  expect(await storage.games.read()).toEqual([]);
});

const kinds = async ({ games }: Progress) => (await games.entriesOf('one')).map(({ kind }) => kind);

const solved = {
  kind: 'free',
  puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 8123,
} as const;

const noDialogs = { save: async () => {}, choose: async () => undefined };
