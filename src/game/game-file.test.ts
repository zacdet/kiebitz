import { expect, test } from 'vitest';
import { GameFile } from './game-file';
import { readGame } from './pgn';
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

test('a mark at the beginning of a file, or of one that somebody has added to it, does no harm', async () => {
  // It says that the file is UTF-8.
  const [first, second] = [fromChessCom, inFile({ Black: 'MadeUpPawn' }, '1. e4 1-0')].map(
    (game) => `\ufeff${game}`,
  ) as [string, string];
  expect(await namesIn(second)).toEqual(['MadeUpPawn']);
  const file = await GameFile.open(new Blob([first, second]));
  for (const [i, black] of ['NobodysBishop', 'MadeUpPawn'].entries()) {
    const game = await file.read(i);
    expect([game.source.black, game.failed]).toEqual([black, undefined]);
  }
});

test.each(['[Site "Chess.com]', '[Site Chess.com"]', '[Site', '['])(
  'if one line above the moves is damaged, the others still count: %s',
  async (damaged) => {
    const games = fromChessCom.replace('[Site "Chess.com"]', damaged) + fromLichess;
    expect(games).not.toContain('[Site "Chess.com"]');
    const file = await GameFile.open(new Blob([games]));
    expect(file.count).toBe(2);
    expect(await file.read(0)).toEqual(readGame(fromChessCom));
  },
);

test('wherever a download stops, all games before that place are complete', async () => {
  for (let length = 0; length < fromLichess.length; length += length < 40 ? 1 : 40) {
    const file = await GameFile.open(new Blob([fromChessCom, '\n', fromLichess.slice(0, length)]));
    const games = await Promise.all(Array.from({ length: file.count }, (_, i) => file.read(i)));
    const [first, ...others] = games.toSorted((a, b) => (a.failed ? 1 : 0) - (b.failed ? 1 : 0));
    expect([first!.source.black, first!.failed], `${length}`).toEqual(['NobodysBishop', undefined]);
    for (const { failed } of others) expect(failed).toEqual({ kind: 'cutOff' });
  }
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

test('a list has at hand what it has come past, and nothing of the moves', async () => {
  const file = await GameFile.open(new Blob([fromChessCom, fromLichess]));
  const { source, result } = readGame(fromLichess);
  expect(file.seen(1)).toBeUndefined();
  expect(await file.look(1, new AbortController().signal)).toStrictEqual(file.seen(1));
  expect(file.seen(1)).toStrictEqual({ source, result, failed: undefined });
  expect(file.seen(0)).toBeUndefined();
});

test('only whoever wants to open a game hears that a move is against the rules', async () => {
  const text = inFile({ White: 'InventedRook' }, '1. e4 e5 2. Ke3 1-0');
  const file = await GameFile.open(new Blob([text]));
  expect((await file.look(0, new AbortController().signal))?.failed).toBeUndefined();
  expect((await file.read(0)).failed).toEqual({ kind: 'move', number: 2 });
});

test.each([
  [{ Variant: 'Atomic' }, '1. e4 1-0', 'variant'],
  [{ FEN: '8/8/8/8/8/8/8/K7 w - - 0 1' }, '1. Kb1 1-0', 'start'],
  [{ Result: '1-0' }, '1. e4 e5', 'cutOff'],
])('what else is wrong with it, the list says as well: %s, %s', async (tags, moves, kind) => {
  const file = await GameFile.open(new Blob([inFile(tags, moves)]));
  expect((await file.look(0, new AbortController().signal))?.failed).toEqual({ kind });
});

test.each([
  ['', manyGames(200)],
  [', although nobody can open any of them', manyGames(200).replaceAll('Standard', 'Atomic')],
])(
  'whoever goes past many games only reads those that are left, and not without a rest%s',
  async (_, games) => {
    const rests: number[] = [];
    const file = await GameFile.open(new Blob([games]), async (milliseconds) => {
      rests.push(milliseconds);
    });
    const [past, here] = [new AbortController(), new AbortController()];
    const looks = Array.from({ length: 200 }, (_, i) =>
      file.look(i, (i < 100 ? past : here).signal),
    );
    past.abort();
    const seen = (await Promise.all(looks)).map((look) => look?.source.black);
    const names = Array.from({ length: 100 }, (_, i) => `Made up № ${101 + i}`);
    expect(seen).toEqual([...Array<undefined>(100).fill(undefined), ...names]);
    // Those that are gone need none, and the others leave more than three megabytes behind.
    expect(rests).toEqual([50, 50, 50]);
  },
);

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
  expect(await namesIn(first, second)).toEqual(['second', 'first']);
  expect(await namesIn(second, on('2026.11.13', 'same day'))).toEqual(['second', 'same day']);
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
