import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { BrowserStorage } from './browser-storage';
import { fromFile, inPieces, toFile } from './file';
import { Progress } from './progress';
import { firstFile, firstFileWithGames, text } from './storage.checks';

/** What an app writes. In the examples, every entry has a line of its own. */
const asWritten = (file: string) => file.replaceAll('\n', '');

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
  expect(file).toBe(asWritten(firstFileWithGames));
  expect(JSON.parse(file).version).toBe(2);
});

test('in pieces, a file looks the same, letter by letter', async () => {
  const { results, entries } = JSON.parse(firstFileWithGames);
  const [one, ...others] = entries;
  for (const some of [[entries], [[one], others], [[], [one], [], others, []]]) {
    expect(await text(inPieces(results, ofAll(some)))).toBe(asWritten(firstFileWithGames));
  }
  for (const none of [[], [[]], [[], []]]) {
    const file = inPieces(JSON.parse(firstFile).results, ofAll(none));
    expect(await text(file)).toBe(asWritten(firstFile));
  }
});

test('a file of either version can be read', () => {
  const { results } = JSON.parse(firstFile);
  expect(fromFile(firstFile)).toEqual({ results, entries: [] });
  // The first version of the app has never looked at anything else.
  const more = JSON.stringify({ ...JSON.parse(firstFile), entries: ['e1'] });
  expect(fromFile(more)).toEqual({ results, entries: [] });
  const both = JSON.parse(firstFileWithGames);
  expect(fromFile(firstFileWithGames)).toEqual({ results: both.results, entries: both.entries });
});

test('the example with games has every kind of entry, and games of both colours', () => {
  const { entries } = JSON.parse(firstFileWithGames);
  const all = (field: string) => new Set(entries.map((entry: any) => entry[field]));
  expect(all('kind')).toEqual(new Set(['beginning', 'move', 'takenBack', 'end']));
  expect(all('player')).toEqual(new Set([undefined, 'white', 'black']));
  expect(all('by')).toEqual(new Set([undefined, 'checkmate', 'abandoned']));
});

test('entries that only another version of the app can read are no reason to refuse a file', () => {
  const { entries, ...file } = JSON.parse(firstFileWithGames);
  const [beginning, move, , , , , , , end] = entries;
  const others = [
    { version: 2, id: 'h1' },
    { ...beginning, id: 'h2', version: 2, opponent: 'somebody from far away' },
    { ...move, id: 'h3', kind: 'evaluation', score: { cp: 35 } },
    // A word that every object knows is not a kind either.
    { ...move, id: 'h4', kind: 'constructor' },
    { ...end, id: 'h5', by: 'time' },
    // This version lets every game begin with the usual position.
    { ...beginning, id: 'h6', game: 'g3', start: '7k/8/6K1/8/8/8/8/R7 w - - 99 80' },
  ];
  const content = JSON.stringify({ ...file, entries: [...entries, ...others] });
  expect(fromFile(content)).toEqual({ results: file.results, entries: [...entries, ...others] });
});

async function* ofAll<T>(all: readonly T[]): AsyncGenerator<T> {
  yield* all;
}
