import { expect, test } from 'vitest';
import { GameFile } from './game-file';
import { fromChessCom, fromLichess, inFile, manyGames } from './pgn.test-support';

/** Who has played with Black in each game of a file. */
async function namesIn(...parts: string[]): Promise<(string | undefined)[]> {
  const file = await GameFile.open(new Blob(parts));
  const games = await Promise.all(Array.from({ length: file.count }, (_, i) => file.read(i)));
  return games.map(({ source }) => source.black);
}

test('the games of a file come one after the other, whatever is between them', async () => {
  const names = ['NobodysBishop', 'MadeUpPawn'];
  expect(await namesIn(fromChessCom, '\n\n', fromLichess)).toEqual(names);
  expect(await namesIn(fromChessCom, fromLichess)).toEqual(names);
  expect(await namesIn('\n', fromChessCom.trimEnd(), '\n', fromLichess.trimEnd())).toEqual(names);
  const onWindows = `${fromChessCom}\n\n${fromLichess}`.replaceAll('\n', '\r\n');
  expect(await namesIn(onWindows)).toEqual(names);
});

test('it finds every one of a thousand games, in whatever language the names are', async () => {
  const file = await GameFile.open(new Blob([manyGames(1000)]), async () => {});
  expect(file.count).toBe(1000);
  for (const i of [0, 1, 400, 998, 999]) {
    expect(await file.read(i)).toMatchObject({
      source: { black: `Made up № ${i + 1}` },
      end: { by: 'checkmate', winner: 'white' },
    });
  }
});

test.each(['', '\n', '1. e4 e5 1-0', '{"app":"freibauer","version":1,"results":[]}'])(
  'there is no game in %o',
  async (text) => expect((await GameFile.open(new Blob([text]))).count).toBe(0),
);

test('the latest game comes first, whichever way round the file has them', async () => {
  const on = (day: string, Black: string) => inFile({ Black, Date: day }, '1. e4 1-0');
  const [first, second, third] = [
    on('2026.11.12', 'first'),
    on('2026.11.13', 'second'),
    on('2026.11.14', 'third'),
  ] as const;
  expect(await namesIn(first, second, third)).toEqual(['third', 'second', 'first']);
  expect(await namesIn(third, second, first)).toEqual(['third', 'second', 'first']);
  // If nobody knows when they were, they stay the way they are.
  expect(await namesIn(inFile({ Black: 'one' }, '1. e4 1-0'), first)).toEqual(['one', 'first']);
  expect(await namesIn(first, inFile({ Black: 'one' }, '1. e4 1-0'))).toEqual(['first', 'one']);
});

test('what is wrong with some games does not keep anybody from the others', async () => {
  const file = await GameFile.open(
    new Blob([
      fromChessCom,
      inFile({ Date: '2026.11.13' }, '1. e4 e5 2. Ke3 Nf6 1-0'),
      inFile({ Date: '2026.11.13', Variant: 'Atomic' }, '1. e4 e5 1-0'),
      fromLichess,
      // The download has stopped here.
      fromLichess.slice(0, -20),
    ]),
  );
  const games = await Promise.all(Array.from({ length: file.count }, (_, i) => file.read(i)));
  expect(games.map(({ failed }) => failed?.kind ?? 'fine')).toEqual([
    'fine',
    'move',
    'variant',
    'fine',
    'cutOff',
  ]);
});
