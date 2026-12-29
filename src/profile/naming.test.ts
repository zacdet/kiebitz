import { Chess } from 'chessops/chess';
import { expect, test, vi } from 'vitest';
import type { FoundOpening } from '../game/opening';
import type { KnownOpenings } from '../game/past-blunders';
import { summarize, type Summary } from '../game/summary';
import { allMoves, begin, kept, play } from '../game/game.test-support';
import { openings } from '../openings/openings.test-support';
import { Naming, type Named } from './naming';

/** Games with these moves, the first one the latest. The player had the black pieces and lost. */
const games = (...moves: string[]): Summary[] =>
  moves
    .flatMap((some, i) =>
      summarize(kept(`${i}`, play(begin('black'), some).resign().entries, 10_000 * (100 - i))),
    )
    .sort((a, b) => b.time - a.time);

interface Answer extends Partial<Pick<KnownOpenings, 'missing'>> {
  moves: string[];
  chances?: number[];
}

/** What the app says about how the games have begun, whenever it knows more about them. */
function knowing(...answers: Answer[]) {
  const asked: Summary[][] = [];
  return {
    asked,
    async *openings(some: readonly Summary[]): AsyncGenerator<KnownOpenings> {
      asked.push([...some]);
      for (const { moves, chances, missing } of answers) {
        const known = new Map<string, FoundOpening>();
        for (const [i, one] of moves.entries()) {
          known.set(`${i}`, { moves: one, chances: chances?.[i] });
        }
        yield { known, missing };
      }
    },
  };
}

/** What it says one after the other: each opening with the number of its games, and what is missing. */
async function said(naming: Naming, some: Summary[]) {
  const answers: unknown[] = [];
  for await (const { black, missing } of naming.of(some, openings)) {
    answers.push([
      Object.fromEntries(black.map(({ family, games }) => [family, games.length])),
      missing,
    ]);
  }
  return answers;
}

const sicilian = 'e2e4 c7c5';
const english = 'c2c4 e7e5';

test('it says what a player has opened with', async () => {
  const naming = new Naming(knowing({ moves: [sicilian, english, sicilian] }));
  expect(await said(naming, games(sicilian, english, sicilian))).toEqual([
    [{ 'Sicilian Defense': 2, 'English Opening': 1 }, undefined],
  ]);
});

test('and how the player stood after it, where that is known', async () => {
  const past = knowing({ moves: [sicilian, english, sicilian], chances: [40] });
  const { value } = await new Naming(past).of(games(sicilian, english, sicilian), openings).next();
  expect((value as Named).black.map(({ family, afterwards }) => [family, afterwards])).toEqual([
    ['Sicilian Defense', { chances: 40, games: 1 }],
    ['English Opening', undefined],
  ]);
});

test('and once more whenever the app knows more, or why nobody does', async () => {
  const past = knowing(
    { moves: [sicilian], missing: 'toCome' },
    { moves: [sicilian, english], missing: 'unreadable' },
  );
  expect(await said(new Naming(past), games(sicilian, english, english))).toEqual([
    [{ 'Sicilian Defense': 1 }, 'toCome'],
    [{ 'Sicilian Defense': 1, 'English Opening': 1 }, 'unreadable'],
  ]);
});

test('nobody asks about games that do not count', async () => {
  const [over] = games(sicilian);
  const running = { ...over!, id: '1', end: undefined };
  const setUp = {
    ...over!,
    id: '2',
    beginning: { ...over!.beginning, start: '4k3/8/8/8/8/8/8/4K2R w K - 0 1' },
  };
  const past = knowing({ moves: [sicilian] });
  const naming = new Naming(past);
  expect(await said(naming, [running, over!, setUp])).toEqual([
    [{ 'Sicilian Defense': 1 }, undefined],
  ]);
  expect(past.asked).toEqual([[over]]);
});

test('it rests after every 50 names, and never looks for one twice', async () => {
  // Every first move with every reply
  const pairs = allMoves(Chess.default()).flatMap((first) =>
    allMoves(play(begin('white'), first).line.position).map((reply) => `${first} ${reply}`),
  );
  const moves = pairs.slice(0, 120);
  const rest = vi.fn(async () => {});
  const naming = new Naming(knowing({ moves }), rest);
  const first = await said(naming, games(...moves));
  expect(rest).toHaveBeenCalledTimes(2);
  expect(await said(naming, games(...moves))).toEqual(first);
  expect(rest).toHaveBeenCalledTimes(2);
});
