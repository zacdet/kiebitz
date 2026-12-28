import { expect, test } from 'vitest';
import { fromFile, toFile } from './file';
import { firstFile, firstFileWithGames } from './storage.checks';

/** What an app writes. In the examples, every entry has a line of its own. */
const asWritten = (file: string) => file.replaceAll('\n', '');

test('without games, a file is what the first version of the app has written, letter by letter', () => {
  const { results } = JSON.parse(firstFile);
  expect(toFile(results, [])).toBe(asWritten(firstFile));
});

test('with games, it has version 2, and the results in it look the same as ever', () => {
  const { results, entries } = JSON.parse(firstFileWithGames);
  const file = toFile(results, entries);
  expect(file).toBe(asWritten(firstFileWithGames));
  expect(JSON.parse(file).version).toBe(2);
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
  ];
  const content = JSON.stringify({ ...file, entries: [...entries, ...others] });
  expect(fromFile(content)).toEqual({ results: file.results, entries: [...entries, ...others] });
});
