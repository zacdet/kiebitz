import { expect, test } from 'vitest';
import type { KeptEntry } from '../game/entry';
import { readIn } from '../game/game.test-support';
import { fromLichess } from '../game/pgn.test-support';
import { toFile } from './file';
import { Games } from './games';
import { shellBehind, type Request } from './mac-shell';
import { MacStorage } from './mac-storage';
import { Progress } from './progress';
import type { NewResult } from './result';
import type { Kept } from './storage';
import {
  byId,
  checks,
  everything,
  firstAttempts,
  firstFile,
  firstFileWithGames,
  gamesWithHalts,
  played,
} from './storage.checks';

// In the window of the Mac app, `pnpm mac:check` runs them.
for (const [name, check] of Object.entries(checks)) {
  test(`the storage for the Mac app: ${name}`, () => {
    const mac = new Mac();
    return check((device) => mac.storage(device));
  });
}

// The games are read piece by piece. A line rarely ends where a piece does, or it is longer.
for (const piece of [7, 100]) {
  test(`the storage for the Mac app does the same with pieces of ${piece}`, async () => {
    for (const [name, check] of Object.entries(checks)) {
      const mac = new Mac();
      await check((device) => mac.storage(device, piece)).catch((error) => {
        throw new Error(name, { cause: error });
      });
    }
  });
}

test('there is something to check', () => {
  expect(Object.keys(checks)).not.toEqual([]);
});

test('however many games there are, they never come or go in one piece', async () => {
  const mac = new Mac();
  await mac.storage().games.add(copiesOf('g1', 1000));
  const file = mac.files.get('games.jsonl')!;
  expect(file.length).toBeGreaterThan(1_000_000);
  expect(await mac.storage().games.read({ field: 'game', values: ['g1 999'] })).toHaveLength(9);
  expect(mac.longest).toBeLessThanOrEqual(64 * 1024);
  // Nor do they go one by one, because the page waits for the disk every time.
  expect(mac.timesAdded).toBeLessThan(file.length / (32 * 1024));
  // Each line is about one game, so nobody has to take in all of them to find one.
  const lines = file.split('\n').filter((line) => line !== '');
  expect(lines).toHaveLength(1000);
});

test('whoever makes a list of games does not get to read their moves', async () => {
  const mac = new Mac();
  await new Games(mac.storage()).add([copiesOf('g1', 25)]);
  expect((await new Games(mac.storage()).list()).games).toHaveLength(25);
  expect(mac.handedOut).toContain('"kind":"beginning"');
  expect(mac.handedOut).not.toContain('"kind":"move"');
});

test('nor those of a game from elsewhere that they have opened', async () => {
  const mac = new Mac();
  await new Games(mac.storage()).keep('one', readIn(fromLichess, 'white'));
  mac.handedOut = '';
  expect((await new Games(mac.storage()).list()).games).toHaveLength(1);
  expect(mac.handedOut).toContain('"kind":"end"');
  expect(mac.handedOut).not.toContain('"kind":"move"');
});

test('whoever asks for the attempts at blunders gets nothing else, and nobody else gets them', async () => {
  const mac = new Mac();
  const attempts = JSON.parse(firstAttempts).map((entry: KeptEntry) => ({ ...entry, after: 'e9' }));
  await new Games(mac.storage()).add([[...entriesOf('g1'), ...attempts]]);
  mac.handedOut = '';
  expect(await new Games(mac.storage()).attempts()).toEqual(attempts);
  expect(mac.handedOut).not.toMatch(/"kind":"(beginning|move|end)"/);
  mac.handedOut = '';
  expect((await new Games(mac.storage()).list()).games).toHaveLength(1);
  expect(mac.handedOut).not.toContain('"kind":"attempt"');
});

test('nor where the games have stopped, unless somebody asks for it', async () => {
  const mac = new Mac();
  await new Games(mac.storage()).add([gamesWithHalts]);
  mac.handedOut = '';
  const { games: list } = await new Games(mac.storage()).list();
  expect(list.map(({ id, help }) => [id, help])).toEqual([
    ['h3', undefined],
    ['h2', 'solution'],
    ['h1', 'takenBack'],
  ]);
  expect(mac.handedOut).not.toMatch(/"kind":"(halt|hint)"/);
});

test('nor what the engine has found, if the games stop after blunders', async () => {
  const mac = new Mac();
  await new Games(mac.storage()).add([gamesWithHalts]);
  // The same once more, but one step after the other, as if somebody played here
  const here = new Games(mac.storage());
  for (const { id, version, device, time, ...entry } of gamesWithHalts) {
    await here.record(`${entry.game} played`, [entry]);
  }
  mac.handedOut = '';
  const { games: list } = await new Games(mac.storage()).list({ withHalts: true });
  expect(Object.fromEntries(list.map(({ id, help }) => [id, help]))).toEqual({
    h1: 'replaced',
    h2: 'solution',
    h3: undefined,
    'h1 played': 'replaced',
    'h2 played': 'solution',
    'h3 played': undefined,
  });
  expect(mac.handedOut).toContain('"kind":"halt"');
  expect(mac.handedOut).not.toContain('"kind":"evaluation"');
  // Of a game from a file, the last move comes together with the end.
  expect(mac.handedOut.split('"kind":"move"')).toHaveLength(1 + 3);
});

test('however many games there are, they go into a file piece by piece', async () => {
  const mac = new Mac();
  const all = copiesOf('g1', 1000);
  await mac.storage().games.add(all);
  // One line is there twice, for example because only the answer was lost.
  await mac.storage().games.add(all.slice(0, 9));
  const pieces: string[] = [];
  const save = async (_: string, content: AsyncIterable<string>) => {
    for await (const piece of content) pieces.push(piece);
  };
  await new Progress(mac.storage(), { ...mac.dialogs, save }).save();
  expect(mac.timesRested).toBe(Math.floor(mac.files.get('games.jsonl')!.length / 2 ** 20));
  expect(mac.timesRested).toBeGreaterThan(0);
  expect(Math.max(...pieces.map(({ length }) => length))).toBeLessThan(70 * 1024);
  expect(JSON.parse(pieces.join('')).entries.toSorted(byId)).toEqual(all.toSorted(byId));
});

// It would take a page for one that hangs, and quit although some of the file is still missing.
test('while a large file is read in, the Mac app never has to wait long for a request', async () => {
  const mac = new Mac();
  const all = copiesOf('g1', 3000);
  const file = new Blob([toFile([], all)]);
  expect(file.size).toBeGreaterThan(3 * 2 ** 20);
  let silence = 0;
  let longest = 0;
  const slice = file.slice.bind(file);
  file.slice = (from, to) => {
    const piece = slice(from, to);
    longest = Math.max(longest, (silence += piece.size));
    return piece;
  };
  mac.onrequest = () => (silence = 0);
  const progress = new Progress(
    mac.storage(),
    { ...mac.dialogs, choose: async () => file },
    undefined,
    mac.rest,
  );
  expect(await progress.readIn()).toEqual({ results: 0, games: 3000 });
  expect(longest).toBeLessThanOrEqual(1.25 * 2 ** 20);
});

test.each([
  ['in one lot', (all: KeptEntry[]) => [all]],
  ['one by one, with the beginning at the end', (all) => all.toReversed().map((one) => [one])],
])(
  'a crash while games come in cuts none of them in two, wherever it happens: %s',
  async (_, by) => {
    const all = [...entriesOf('g2'), ...entriesOf('g1')].toSorted((a, b) => a.time - b.time);
    const mac = new Mac();
    await new Games(mac.storage()).add(by(all));
    const file = mac.files.get('games.jsonl')!;
    const seen = new Set<string>();
    for (let end = 0; end < file.length; end++) {
      mac.files.set('games.jsonl', file.slice(0, end));
      const { games: list } = await new Games(mac.storage()).list();
      for (const { id } of list) {
        expect(await new Games(mac.storage()).entriesOf(id)).toEqual(entriesOf(id));
      }
      seen.add(list.map(({ id }) => id).join());
      // Whoever reads the same file in again gets all of them.
      expect(await new Games(mac.storage()).add(by(all))).toBe(2 - list.length);
      expect((await everything(mac.storage().games)).toSorted(byId)).toEqual(all.toSorted(byId));
    }
    // The games come one after the other, whichever is first.
    expect([...seen].map((games) => games.length)).toEqual([0, 2, 5]);
    expect(seen.has('g2,g1')).toBe(true);
  },
);

test('what goes on in a game that is there already is added in one line', async () => {
  const [beginning, ...others] = entriesOf('g1');
  const mac = new Mac();
  await new Games(mac.storage()).add([[beginning!]]);
  const before = mac.files.get('games.jsonl')!;
  // In the file, they may be in several lines.
  await new Games(mac.storage()).add(others.map((one) => [one]));
  // A move without what was taken back before it could count for something else.
  const added = mac.files.get('games.jsonl')!.slice(before.length);
  expect(added).toBe(`\n${JSON.stringify(others)}\n`);
});

test('nothing is missing in the middle of a game, wherever a crash happens', async () => {
  const steps = played('g1');
  const mac = new Mac();
  const storage = mac.storage();
  const games = new Games(storage);
  // These are written, but the answer is lost. So they come again, together with the next ones.
  const { add } = storage.games;
  storage.games.add = async (entries) => {
    await add.call(storage.games, entries);
    throw new Error('No answer');
  };
  await games.record('one', steps.slice(0, 5), 1);
  const before = mac.files.get('games.jsonl')!.length;
  storage.games.add = add;
  await games.record('one', steps.slice(5), 2);
  const file = mac.files.get('games.jsonl')!;
  const seen = new Set<number>();
  for (let end = before; end <= file.length; end++) {
    mac.files.set('games.jsonl', file.slice(0, end));
    const entries = await new Games(mac.storage()).entriesOf('one');
    expect(entries).toMatchObject(steps.slice(0, entries.length));
    seen.add(entries.length);
  }
  expect(seen).toEqual(new Set([5, steps.length]));
});

test('a crash while something is written harms nothing else, wherever it happens', async () => {
  const [first, second, third, next] = JSON.parse(firstFile).results;
  const mac = new Mac();
  await mac.storage().device();
  await mac.storage().add([first]);
  await mac.storage().add([second, third]);
  const file = mac.files.get('progress.jsonl')!;
  for (let end = 0; end < file.length; end++) {
    mac.files.set('progress.jsonl', file.slice(0, end));
    const kept = await mac.storage().read();
    // What was added together is there together, or not at all.
    expect([[], [first], [first, second, third]]).toContainEqual(kept);

    const device = await mac.storage().device();
    await mac.storage().add([next]);
    expect(await mac.storage().device()).toBe(device);
    expect(await mac.storage().read()).toEqual([...kept, next]);
  }
});

test('if one result cannot be written, the later ones wait with it', async () => {
  const mac = new Mac();
  const progress = new Progress(mac.storage(), mac.dialogs);
  const times = async () => (await progress.results()).map(({ time }) => time);
  await progress.record(solved, 1);
  mac.room = 100;
  await progress.record(solved, 2);
  await progress.record(solved, 3);
  expect(progress.notKept).toBe(true);
  expect(await times()).toEqual([1]);
  mac.room = Infinity;
  await progress.record(solved, 4);
  expect(progress.notKept).toBe(false);
  expect(await times()).toEqual([1, 2, 3, 4]);
});

test('the file that the first version has left can still be read', async () => {
  const { results } = JSON.parse(firstFile);
  // Like the file for reading in, this is never to be changed.
  const entries = [{ device: 'd1' }, results.slice(0, 1), results.slice(1)];
  const mac = new Mac();
  mac.files.set('progress.jsonl', entries.map((entry) => `\n${JSON.stringify(entry)}\n`).join(''));
  expect(await mac.storage().device()).toBe('d1');
  expect(await mac.storage().read()).toEqual(results);
});

test('what is added to that file looks the same as ever, letter by letter', async () => {
  const mac = new Mac();
  const [result] = JSON.parse(firstFile).results;
  mac.files.set('progress.jsonl', '\n{"device":"d1"}\n');
  await mac.storage().add([result]);
  expect(mac.files.get('progress.jsonl')).toBe(
    '\n{"device":"d1"}\n' +
      '\n[{"version":1,"id":"a1","device":"d1","time":1798282800000,"kind":"free",' +
      '"puzzle":{"id":"00sHx","rating":1760,"deviation":80,"area":"tactics"},"solved":true,' +
      '"duration":8123}]\n',
  );
});

test('entries of a newer version stay in the file and do not get in the way', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const mac = new Mac();
  await mac.storage().add([first]);
  const newer = '\n{"goal":2000}\n\n[42,null,{"id":7}]\n';
  mac.files.set('progress.jsonl', mac.files.get('progress.jsonl') + newer);
  await mac.storage().device();
  await mac.storage().add([second]);
  expect(await mac.storage().read()).toEqual([first, second]);
  expect(mac.files.get('progress.jsonl')).toContain(newer);
  // It is the same with games.
  const game = entriesOf('g1');
  mac.files.set('games.jsonl', newer);
  await new Games(mac.storage()).add([game]);
  expect((await everything(mac.storage().games)).toSorted(byId)).toEqual(game.toSorted(byId));
  expect(mac.files.get('games.jsonl')).toContain(newer);
});

test('whoever reads in nothing new leaves both files as they are', async () => {
  const mac = new Mac();
  const choose = async () => new Blob([firstFileWithGames]);
  const progress = new Progress(mac.storage(), { ...mac.dialogs, choose });
  expect(await progress.readIn()).toEqual({ results: 1, games: 2 });
  const before = new Map(mac.files);
  expect(await progress.readIn()).toEqual({ results: 0, games: 0 });
  expect(mac.files).toEqual(before);
});

test('an id that another window makes up a little later does not count', async () => {
  const mac = new Mac();
  const storage = mac.storage();
  const device = await storage.device();
  const later = '\n{"device":"later"}\n';
  mac.files.set('progress.jsonl', mac.files.get('progress.jsonl') + later);
  expect(await storage.device()).toBe(device);
  expect(await mac.storage().device()).toBe(device);
});

test('whoever reads everything meanwhile does not bring in a second id', async () => {
  const mac = new Mac();
  const storage = mac.storage();
  await storage.device();
  const file = mac.files.get('progress.jsonl');
  mac.isSlow = true;
  await Promise.all([storage.device(), storage.read()]);
  expect(mac.files.get('progress.jsonl')).toBe(file);
});

test('letters and signs of every kind stay what they are', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const storage = new Mac().storage();
  const written = { ...first, note: 'Dvořák über „♞f3“\n\u2028\u007f😀\ud800' };
  await storage.add([written]);
  expect(await storage.read()).toEqual([written]);
  await storage.add([second]);
  expect(await storage.read()).toEqual([written, second]);
});

test('what was read once is not read again, but for its end', async () => {
  const [first, second, third] = JSON.parse(firstFile).results;
  const mac = new Mac();
  const storage = mac.storage();
  await storage.add([first]);
  await storage.add([second]);
  await storage.read();
  await storage.add([third]);
  mac.handedOut = '';
  expect(await storage.read(ids(first, second))).toEqual([third]);
  expect(mac.handedOut).toContain(third.id);
  expect(mac.handedOut).not.toContain(first.id);
});

test('whoever knows nothing gets what is in the file now, whatever has happened to it', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const mac = new Mac();
  const storage = mac.storage();
  await storage.add([first]);
  await storage.read();
  // It is just as long and ends the same way.
  const changed = mac.files.get('progress.jsonl')!.replace(first.id, second.id);
  mac.files.set('progress.jsonl', changed);
  expect(await storage.read()).toEqual([{ ...first, id: second.id }]);
});

for (const [size, count] of [
  ['shorter', 2],
  ['longer', 1],
] as const) {
  test(`if a ${size} file replaces the one of the open app, all of it counts`, async () => {
    const [next, ...results] = JSON.parse(firstFile).results;
    const [before, after] = [results.slice(0, count), results.slice(count)];
    const mac = new Mac();
    const [storage, other] = [mac.storage(), mac.storage('other')];
    const device = await storage.device();
    for (const result of before) await storage.add([result]);
    expect(await storage.read()).toEqual(before);
    await other.device();
    for (const result of after) await other.add([result]);
    mac.files.set('progress.jsonl', mac.files.get('other.progress.jsonl')!);

    expect(await storage.read(ids(...before))).toEqual(after);
    expect(await storage.device()).not.toBe(device);
    await storage.add([next]);
    expect(await storage.read()).toEqual([...after, next]);
  });
}

test('if somebody deletes the file while the app is open, a new one begins', async () => {
  const [first, second] = JSON.parse(firstFile).results;
  const mac = new Mac();
  const storage = mac.storage();
  await storage.add([first]);
  expect(await storage.read()).toEqual([first]);
  mac.files.delete('progress.jsonl');
  expect(await storage.read(ids(first))).toEqual([]);
  await storage.add([second]);
  expect(await storage.read()).toEqual([second]);
});

const ids = (...results: Kept[]) => new Set(results.map(({ id }) => id));

/** The entries of a game in the example. */
const entriesOf = (game: string): KeptEntry[] =>
  JSON.parse(firstFileWithGames).entries.filter((entry: KeptEntry) => entry.game === game);

/** So many games that are all the same as this one. */
const copiesOf = (game: string, count: number): KeptEntry[] =>
  Array.from({ length: count }, (_, i) =>
    entriesOf(game).map((entry) => ({ ...entry, id: `${entry.id} ${i}`, game: `${game} ${i}` })),
  ).flat();

const solved: NewResult = {
  kind: 'free',
  puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 8123,
};

/** Stands in for the Mac app and its data folder. */
class Mac {
  readonly files = new Map<string, string>();
  /** How many characters still fit on the disk. */
  room = Infinity;
  /** Everything the page got to read. */
  handedOut = '';
  /** Between two answers, there is time for the page to go on. */
  isSlow = false;
  readonly dialogs = { save: async () => {}, choose: async () => undefined };

  /** How many characters have come or gone at once, at most. */
  longest = 0;
  /** How often something was added to a file. */
  timesAdded = 0;
  /** How often the page took a rest. */
  timesRested = 0;
  onrequest = () => {};
  readonly rest = shellBehind((request) => this.answer(request)).rest;

  /** What the page of a window uses. Every window has one of its own. */
  storage(name?: string, piece?: number): MacStorage {
    return new MacStorage(
      shellBehind((request) => this.answer(request)),
      name,
      piece,
    );
  }

  private async answer(request: Request): Promise<unknown> {
    this.onrequest();
    if (request.do === 'save' || request.do === 'describe') throw new Error('There is no window');
    if (request.do === 'rest') return void this.timesRested++;
    if (this.isSlow) await new Promise((resolve) => setTimeout(resolve));
    const content = this.files.get(request.file) ?? '';
    const handOut = (answer: string) => {
      this.handedOut += answer;
      this.longest = Math.max(this.longest, answer.length);
      return answer;
    };
    if (request.do === 'find') {
      const isWanted = (line: string) => request.texts.some((text) => line.includes(text));
      return handOut(content.split('\n').filter(isWanted).join('\n'));
    }
    if (request.do === 'read') {
      const { from, count = Infinity } = request;
      return from > content.length ? undefined : handOut(content.slice(from, from + count));
    }
    this.longest = Math.max(this.longest, request.text.length);
    this.timesAdded++;
    // One byte for every character
    if (/[^\n\x20-\x7e]/.test(request.text)) throw new Error('This is not plain text');
    this.files.set(request.file, content + request.text.slice(0, this.room));
    if (request.text.length > this.room) throw new Error('The disk is full');
  }
}
