import { Chess } from 'chessops/chess';
import { expect, test, vi } from 'vitest';
import type { FoundOpening } from '../game/opening';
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

/** What the app knows about how the games have begun, every time that somebody asks. */
function knowing(
  ...answers: { moves: (string | undefined)[]; chances?: number[]; others?: Promise<void> }[]
) {
  const asked: Summary[][] = [];
  return {
    asked,
    openings: async (some: readonly Summary[]) => {
      asked.push([...some]);
      const { moves, chances, others } = answers[Math.min(asked.length, answers.length) - 1]!;
      const known = new Map<string, FoundOpening>();
      moves.forEach((some, i) => {
        if (some !== undefined) known.set(`${i}`, { moves: some, chances: chances?.[i] });
      });
      return { known, others };
    },
  };
}

const all = { isDone: true, isAll: true };
const moreToCome = { isDone: false, isAll: false };
const othersUnreadable = { isDone: true, isAll: false };

/** What it says one after the other: each opening with the number of its games, and what is missing. */
async function said(naming: Naming, some: Summary[]) {
  const answers: unknown[] = [];
  for await (const { black, isDone, isAll } of naming.of(some, openings)) {
    answers.push([
      Object.fromEntries(black.map(({ family, games }) => [family, games.length])),
      { isDone, isAll },
    ]);
  }
  return answers;
}

const sicilian = 'e2e4 c7c5';
const english = 'c2c4 e7e5';

test('it says what a player has opened with', async () => {
  const naming = new Naming(knowing({ moves: [sicilian, english, sicilian] }));
  expect(await said(naming, games(sicilian, english, sicilian))).toEqual([
    [{ 'Sicilian Defense': 2, 'English Opening': 1 }, all],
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

test('and once more when the app has looked through the other games', async () => {
  const others = Promise.resolve();
  const past = knowing(
    { moves: [sicilian], others },
    { moves: [sicilian, english], others },
    { moves: [sicilian, english, english] },
  );
  const naming = new Naming(past);
  expect(await said(naming, games(sicilian, english, english))).toEqual([
    [{ 'Sicilian Defense': 1 }, moreToCome],
    [{ 'Sicilian Defense': 1, 'English Opening': 1 }, moreToCome],
    [{ 'English Opening': 2, 'Sicilian Defense': 1 }, all],
  ]);
});

test('until then, it does not ask again', async () => {
  const { promise: others, resolve: goOn } = Promise.withResolvers<void>();
  const past = knowing({ moves: [sicilian], others }, { moves: [sicilian, english] });
  const naming = new Naming(past).of(games(sicilian, english), openings);
  await naming.next();
  const more = naming.next();
  // Long enough for everything that nobody has to wait for
  await new Promise((done) => setTimeout(done));
  expect(past.asked).toHaveLength(1);
  goOn();
  await more;
  expect(past.asked).toHaveLength(2);
});

test('if some of the games cannot be read, it says so and does not ask for ever', async () => {
  const past = knowing({ moves: [sicilian], others: Promise.resolve() });
  const naming = new Naming(past);
  expect(await said(naming, games(sicilian, english))).toEqual([
    [{ 'Sicilian Defense': 1 }, moreToCome],
    [{ 'Sicilian Defense': 1 }, othersUnreadable],
  ]);
  expect(past.asked).toHaveLength(2);
});

test('a game that ends while the app looks through others is not missing', async () => {
  const others = Promise.resolve();
  const past = knowing(
    { moves: [sicilian], others },
    // The app is done with those that were there when it began. Nobody is looking at the new one.
    { moves: [sicilian, sicilian] },
    { moves: [sicilian, sicilian, english] },
  );
  const answers = await said(new Naming(past), games(sicilian, sicilian, english));
  expect(answers.at(-1)).toEqual([{ 'Sicilian Defense': 2, 'English Opening': 1 }, all]);
});

test('once it knows them all, it does not wait for whatever else the app is looking at', async () => {
  const past = knowing({ moves: [sicilian, english], others: new Promise(() => {}) });
  expect(await said(new Naming(past), games(sicilian, english))).toEqual([
    [{ 'Sicilian Defense': 1, 'English Opening': 1 }, all],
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
  expect(await said(naming, [running, over!, setUp])).toEqual([[{ 'Sicilian Defense': 1 }, all]]);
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
