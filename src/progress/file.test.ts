import 'fake-indexeddb/auto';
import { expect, test, vi } from 'vitest';
import { BrowserStorage } from './browser-storage';
import { fromFile, inPieces, toFile } from './file';
import { Progress } from './progress';
import { firstFile, firstFileWithGames, firstHalt, text } from './storage.checks';

/** What an app writes, wherever it begins a new line. In the examples, every entry has its own. */
const asWritten = (file: string) => file.replaceAll('\n', '');

/** What is in a file, with all of its entries at once. */
async function readAll(content: string) {
  const file = await fromFile(new Blob([content]));
  if ('failed' in file) return file;
  return { ...file, entries: (await lotsOf(file.entries)).flat() };
}

async function lotsOf<T>(entries: AsyncIterable<T>): Promise<T[]> {
  const all: T[] = [];
  for await (const some of entries) all.push(some);
  return all;
}

/**
 * What the app has made of the result below before it kept any games, but with short ids. This is
 * never to be changed.
 */
const before =
  '{"app":"freibauer","version":1,"results":[{"kind":"test","round":"r1","selfAssessment":1200,' +
  '"puzzle":{"id":"00sHx","rating":1760,"deviation":80,"area":"tactics"},"solved":false,' +
  '"duration":2310,"wrongMove":{"ply":2,"move":"e2e4"},"version":1,"id":"a1","time":1798282860000,' +
  '"device":"d1"}]}';

test('a result that is recorded now looks the same as ever, letter by letter', async () => {
  let saved = '';
  const progress = new Progress(new BrowserStorage('letters'), {
    save: async (_, content) => void (saved = await text(content)),
    choose: async () => undefined,
  });
  await progress.record(
    {
      kind: 'test',
      round: 'r1',
      selfAssessment: 1200,
      puzzle: { id: '00sHx', rating: 1760, deviation: 80, area: 'tactics' },
      solved: false,
      duration: 2310,
      wrongMove: { ply: 2, move: 'e2e4' },
    },
    1798282860000,
  );
  await progress.save();
  const [result] = await progress.results();
  expect(saved.replace(result!.id, 'a1').replace(result!.device, 'd1')).toBe(before);
});

test('without games, a file has version 1 and looks like those from before', () => {
  const { results } = JSON.parse(firstFile);
  expect(toFile(results, [])).toBe(asWritten(firstFile));
});

test('with games, it has version 2, and the results in it look the same as ever', () => {
  const { results, entries } = JSON.parse(firstFileWithGames);
  const file = toFile(results, entries);
  expect(asWritten(file)).toBe(asWritten(firstFileWithGames));
  expect(JSON.parse(file).version).toBe(2);
  // The lines make it possible to read a large file bit by bit.
  expect(file.split('\n').slice(1, -1).join('\n')).toBe(
    entries.map((entry: unknown) => JSON.stringify(entry)).join(',\n'),
  );
});

test('in pieces, a file looks the same, letter by letter', async () => {
  const { results, entries } = JSON.parse(firstFileWithGames);
  const [one, ...others] = entries;
  for (const some of [[entries], [[one], others], [[], [one], [], others, []]]) {
    const file = await text(inPieces(results, ofAll(some)));
    expect(asWritten(file)).toBe(asWritten(firstFileWithGames));
    expect(JSON.parse(file)).toEqual({ app: 'freibauer', version: 2, results, entries });
    expect(await readAll(file)).toEqual({ results, entries });
  }
  for (const none of [[], [[]], [[], []]]) {
    const file = inPieces(JSON.parse(firstFile).results, ofAll(none));
    expect(await text(file)).toBe(asWritten(firstFile));
  }
});

test('a file of either version can be read', async () => {
  const { results } = JSON.parse(firstFile);
  expect(await readAll(firstFile)).toEqual({ results, entries: [] });
  // The first version of the app has never looked at anything else.
  const { entries } = JSON.parse(firstFileWithGames);
  const more = toFile(results, entries).replace('"version":2', '"version":1');
  for (const file of [more, asWritten(more)]) {
    expect(await readAll(file)).toEqual({ results, entries: [] });
  }
  const both = JSON.parse(firstFileWithGames);
  expect(await readAll(firstFileWithGames)).toEqual({ results: both.results, entries });
  // The line breaks may be anywhere, because another program may have written it once more.
  for (const space of [undefined, 1]) {
    const again = JSON.stringify(both, null, space);
    expect(await readAll(again)).toEqual({ results: both.results, entries });
  }
  // Or somebody has opened one that the app has written, and the editor has added something.
  const written = toFile(both.results, entries);
  const oddly = written.replace('"kind":"move"', '"kind":\n"move"');
  for (const file of [oddly, `${written}\n`, written.replaceAll('\n', '\r\n')]) {
    expect(file).not.toBe(written);
    expect(await readAll(file)).toEqual({ results: both.results, entries });
  }
});

test('from a large file, nobody has to take in all entries at once', async () => {
  const { entries } = JSON.parse(firstFileWithGames);
  const many = Array.from({ length: 10_000 }, (_, i) => ({ ...entries[1], id: `e${i}` }));
  const written = toFile([], many);
  for (const content of [written, await text(inPieces([], ofAll([many]))), asWritten(written)]) {
    const blob = new Blob([content]);
    const readWhole = vi.spyOn(blob, 'text');
    const file = await fromFile(blob);
    if ('failed' in file) throw new Error(file.failed);
    // As often as somebody asks for them
    for (let i = 0; i < 2; i++) {
      const all = await lotsOf(file.entries);
      expect(all.flat()).toEqual(many);
      expect(Math.max(...all.map(({ length }) => length))).toBeLessThan(many.length / 3);
    }
    // The app has written the first two itself, so it knows where the lines are.
    expect(readWhole).toHaveBeenCalledTimes(content.includes('\n') ? 0 : 1);
  }
});

test('whoever goes through a large file rests after every megabyte', async () => {
  const { entries } = JSON.parse(firstFileWithGames);
  const written = toFile([], Array(30_000).fill(entries[1]));
  const megabytes = Math.floor(written.length / 2 ** 20);
  expect(megabytes).toBeGreaterThan(1);
  const setTimeout = vi.spyOn(globalThis, 'setTimeout');
  const rests = () => setTimeout.mock.calls.filter(([, time]) => time === 50).length;
  await fromFile(new Blob([firstFileWithGames]));
  // Nobody has to wait for a small one.
  expect(rests()).toBe(0);
  await fromFile(new Blob([written]));
  expect(rests()).toBe(megabytes);
  setTimeout.mockRestore();
});

test('letters that take several bytes may be anywhere in a large file', async () => {
  const { entries } = JSON.parse(firstFileWithGames);
  // There is hardly anything else in it, so some of its pieces end in the middle of a letter.
  const many = Array.from({ length: 500 }, (_, i) => ({
    ...entries[1],
    id: `${i}${'♞é'.repeat(1000)}`,
  }));
  const { entries: found } = (await readAll(toFile([], many))) as { entries: typeof many };
  expect(found.filter(({ id }, i) => id !== many[i]!.id)).toHaveLength(0);
  expect(found).toHaveLength(many.length);
});

test('one line that is wrong is enough to refuse a large file', async () => {
  const { entries } = JSON.parse(firstFileWithGames);
  const many = Array.from({ length: 2500 }, (_, i) => ({ ...entries[1], id: `e${i}` }));
  const lines = toFile([], many).split('\n');
  expect(lines.length).toBeGreaterThan(4);
  const [first, one, ...others] = lines as [string, string, ...string[]];
  for (const damaged of [
    [first, one.slice(0, -1), ...others],
    [first, `${one},`, ...others],
    [first, one.slice(0, -9), ...others],
    [first, one.replace('"move":"', '"move":"x'), ...others],
    [...lines, 'more'],
    [...lines, ']}'],
    [...lines.slice(0, -1), ']'],
    lines.slice(0, -1),
    lines.slice(1),
  ]) {
    expect(await readAll(damaged.join('\n'))).toEqual({ failed: 'broken' });
  }
});

test('what there is about a halt can be read, and is written the same, letter by letter', async () => {
  const { results, entries } = JSON.parse(firstFileWithGames);
  const more = JSON.parse(firstHalt);
  const file = toFile(results, [...entries, ...more]);
  expect(asWritten(file)).toContain(asWritten(firstHalt).slice(1, -1));
  expect(await readAll(file)).toEqual({ results, entries: [...entries, ...more] });
});

test('the examples have every kind of entry, and games of both colours', () => {
  const entries = [...JSON.parse(firstFileWithGames).entries, ...JSON.parse(firstHalt)];
  const all = (field: string) => new Set(entries.map((entry: any) => entry[field]));
  const kinds = 'beginning move takenBack end evaluation halt hint solution'.split(' ');
  expect(all('kind')).toEqual(new Set(kinds));
  expect(all('player')).toEqual(new Set([undefined, 'white', 'black']));
  expect(all('by')).toEqual(new Set([undefined, 'checkmate', 'abandoned']));
});

test('entries that only another version of the app can read are no reason to refuse a file', async () => {
  const { entries, ...file } = JSON.parse(firstFileWithGames);
  const [beginning, move, , , , , , , end] = entries;
  const others = [
    { version: 2, id: 'h1' },
    { ...beginning, id: 'h2', version: 2, opponent: 'somebody from far away' },
    { ...move, id: 'h3', kind: 'offer', of: 'draw' },
    // A word that every object knows is not a kind either.
    { ...move, id: 'h4', kind: 'constructor' },
    { ...end, id: 'h5', by: 'time' },
    // This version lets every game begin with the usual position.
    { ...beginning, id: 'h6', game: 'g3', start: '7k/8/6K1/8/8/8/8/R7 w - - 99 80' },
  ];
  const content = JSON.stringify({ ...file, entries: [...entries, ...others] });
  expect(await readAll(content)).toEqual({
    results: file.results,
    entries: [...entries, ...others],
  });
});

async function* ofAll<T>(all: readonly T[]): AsyncGenerator<T> {
  yield* all;
}
