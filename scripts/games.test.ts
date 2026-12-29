import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { describe, expect, onTestFinished, test } from 'vitest';
import type { Score } from '../src/engine/engine';
import { blundersIn, readGames, type Game } from './games';

/** A game the way the database has it. The players and their moves are made up. */
const written = (id: string, { time = '600+0', moves = fool } = {}) => `[Event "Rated Rapid game"]
[Site "https://lichess.org/${id}"]
[Date "2026.10.01"]
[Round "-"]
[White "first"]
[Black "second"]
[Result "0-1"]
[UTCDate "2026.10.01"]
[UTCTime "00:00:05"]
[WhiteElo "1100"]
[BlackElo "1850"]
[WhiteRatingDiff "-1"]
[BlackRatingDiff "+1"]
[ECO "A00"]
[Opening "Barnes Opening: Fool's Mate"]
[TimeControl "${time}"]
[Termination "Normal"]

${moves} 0-1

`;

const fool =
  '1. f3 { [%eval -0.7] [%clk 0:10:00] } 1... e5 { [%eval -0.68] [%clk 0:10:00] } ' +
  '2. g4?? { [%eval #-1] [%clk 0:09:55] } 2... Qh4# { [%clk 0:09:58] }';

test('reads the moves of a game and what Lichess found, but not who played it', async () => {
  expect(await gamesIn(written('aaaaaaaa'))).toEqual([
    {
      id: 'aaaaaaaa',
      elo: { white: 1100, black: 1850 },
      moves: [
        { san: 'f3', score: { cp: -70 } },
        { san: 'e5', score: { cp: -68 } },
        { san: 'g4', score: { mate: -1 } },
        { san: 'Qh4#', score: undefined },
      ],
    },
  ]);
});

test('leaves out games that Lichess has not looked at, and those with less than three minutes', async () => {
  const games = await gamesIn(
    [
      written('notrated', { moves: '1. e4 { [%clk 0:10:00] } 1... e5 { [%clk 0:10:00] }' }),
      written('nomoves0', { moves: '' }),
      written('toofast0', { time: '120+1' }),
      written('noclock0', { time: '-' }),
      written('justlong', { time: '180+0' }),
    ].join(''),
  );
  expect(games.map(({ id }) => id)).toEqual(['justlong']);
});

test('reads the start of a file, up to the last game that is whole', async () => {
  const ids = Array.from({ length: 2000 }, (_, i) => `game${`${i}`.padStart(4, '0')}`);
  const text = ids.map((id) => written(id)).join('');
  const whole = zstdCompressSync(text).length;
  const games = await gamesIn(text, Math.floor(whole / 2));
  expect(games.length).toBeGreaterThan(100);
  expect(games.length).toBeLessThan(2000);
  expect(games.map(({ id }) => id)).toEqual(ids.slice(0, games.length));
  for (const { moves } of games) expect(moves).toHaveLength(4);
});

// The rule stands in the source of Lichess, in scalachess and in lila, in Advice.scala. The numbers at
// its limits are worked out by hand with the formula from https://lichess.org/page/accuracy.
describe('a move is a blunder', () => {
  /** What Lichess found before and after a move, for whoever makes it. */
  type Example = [name: string, before: Score, after: Score];

  const isBlunder = (before: Score, after: Score) => {
    const forBlack = (score: Score): Score =>
      'mate' in score ? { mate: -score.mate } : { cp: -score.cp };
    const byWhite = blundersIn(gameWith([undefined, before, after]));
    const byBlack = blundersIn(gameWith([forBlack(before), forBlack(after)]));
    expect([byWhite, byBlack]).toEqual(byWhite.length ? [[2], [1]] : [[], []]);
    return byWhite.length > 0;
  };

  test.each<Example>([
    ['it lowers the chance to win by 15 points of a hundred', { cp: 0 }, { cp: -169 }],
    ['the same for somebody who is ahead', { cp: 500 }, { cp: 247 }],
    // With ten pawns as the most that counts, this would only be 13.5 points.
    ['the same for somebody who is far ahead', { cp: 3000 }, { cp: 450 }],
    ['it lets the opponent give mate', { cp: -700 }, { mate: -8 }],
    ['it gives away a mate, and with it most of the lead', { mate: 3 }, { cp: 700 }],
    ['it gives away a mate, and now the opponent has one', { mate: 3 }, { mate: -3 }],
  ])('if %s', (_, before, after) => expect(isBlunder(before, after)).toBe(true));

  test.each<Example>([
    ['it lowers the chance to win by less', { cp: 0 }, { cp: -168 }],
    ['the same for somebody who is ahead', { cp: 500 }, { cp: 248 }],
    ['the player was as good as lost anyway', { cp: -701 }, { mate: -8 }],
    ['it gives away a mate, but hardly any of the lead', { mate: 3 }, { cp: 701 }],
    ['the mate only takes longer', { mate: 3 }, { mate: 9 }],
    ['the opponent already had a mate', { mate: -5 }, { mate: -2 }],
    ['it helps the player', { cp: -500 }, { cp: 500 }],
  ])('not if %s', (_, before, after) => expect(isBlunder(before, after)).toBe(false));

  test('only if Lichess has looked at the positions before and after it', () => {
    const good = { cp: 0 };
    const bad = { cp: -900 };
    expect(blundersIn(gameWith([bad]))).toEqual([]);
    expect(blundersIn(gameWith([good, undefined, bad]))).toEqual([]);
    expect(blundersIn(gameWith([good, good, bad, good, undefined]))).toEqual([2, 3]);
  });

  const gameWith = (scores: (Score | undefined)[]): Game => ({
    id: 'aaaaaaaa',
    elo: { white: 1500, black: 1500 },
    moves: scores.map((score) => ({ san: 'e4', score })),
  });
});

async function gamesIn(text: string, bytes?: number): Promise<Game[]> {
  const folder = await mkdtemp(join(tmpdir(), 'freibauer-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  const file = join(folder, 'games.pgn.zst');
  await writeFile(file, zstdCompressSync(text).subarray(0, bytes));
  const games = [];
  for await (const game of readGames(file)) games.push(game);
  return games;
}
