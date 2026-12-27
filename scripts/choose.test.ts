import { expect, test } from 'vitest';
import { puzzles } from '../content/packs.test-support.ts';
import { choose, inPacks } from './choose.ts';
import type { Row } from './lichess.ts';

/** Positions of the app that are all different. What else there is to a row does not depend on it. */
const positions = puzzles.filter(({ area }) => area !== 'strategy').slice(0, 1300);

/** Puzzles that are just good enough, and all alike except for these fields. */
const rows = (count: number, fields: Partial<Row> = {}, from = 0): Row[] =>
  positions.slice(from, from + count).map(({ fen, moves }, i) => ({
    id: `${from + i}`,
    fen,
    moves: moves.join(' '),
    rating: 1500,
    deviation: 90,
    popularity: 90,
    plays: 1000,
    themes: 'middlegame short',
    openings: '',
    ...fields,
  }));

const amounts = { exercise: 10, area: 20 };
const chosenOf = async (rows: Row[], kept: string[] = [], each = amounts) =>
  choose(rows, new Set(kept), each);
const ids = (rows: Row[]) => rows.map(({ id }) => id).sort();

test('chooses as many puzzles from every area in every step of 100 points', async () => {
  const all = [
    ...rows(30),
    ...rows(30, { themes: 'long middlegame' }, 30),
    ...rows(30, { themes: 'endgame short' }, 60),
    ...rows(30, { rating: 1599 }, 90),
    ...rows(30, { rating: 1600 }, 120),
    // There are only five of these.
    ...rows(5, { rating: 700 }, 150),
  ];
  const chosen = await chosenOf(all);
  const count = (themes: string, from: number, to: number) =>
    chosen.filter((row) => row.themes === themes && row.rating >= from && row.rating <= to).length;
  expect(count('middlegame short', 1500, 1599)).toBe(20);
  expect(count('long middlegame', 1500, 1599)).toBe(20);
  expect(count('endgame short', 1500, 1599)).toBe(20);
  expect(count('middlegame short', 1600, 1699)).toBe(20);
  expect(count('middlegame short', 700, 799)).toBe(5);
  expect(chosen).toHaveLength(85);
});

test('chooses enough puzzles for every exercise, even if they are rare', async () => {
  const all = [
    ...rows(500),
    ...rows(12, { themes: 'pin short' }, 500),
    ...rows(12, { themes: 'endgame zugzwang' }, 520),
    ...rows(12, { themes: 'middlegame short', openings: 'Sicilian_Defense' }, 540),
  ];
  const chosen = await chosenOf(all);
  expect(chosen.filter(({ themes }) => themes.includes('pin'))).toHaveLength(10);
  expect(chosen.filter(({ themes }) => themes.includes('zugzwang')).length).toBeGreaterThan(9);
  expect(chosen.filter(({ openings }) => openings).length).toBeGreaterThan(9);
});

test('an exercise takes the puzzles from its own area first, then others', async () => {
  const all = [
    ...rows(40, { themes: 'defensiveMove endgame' }),
    ...rows(4, { themes: 'defensiveMove short' }, 40),
    ...rows(40, { themes: 'defensiveMove endgame', rating: 1700 }, 50),
    ...rows(40, { themes: 'defensiveMove short', rating: 1700 }, 90),
  ];
  const chosen = await choose(all, new Set(), { exercise: 10, area: 0 });
  const count = (themes: string, rating: number) =>
    chosen.filter((row) => row.themes === themes && row.rating === rating).length;
  expect(count('defensiveMove short', 1500)).toBe(4);
  expect(count('defensiveMove endgame', 1500)).toBe(6);
  expect(count('defensiveMove short', 1700)).toBe(10);
  expect(count('defensiveMove endgame', 1700)).toBe(0);
});

test('chooses the same puzzles whatever the order of the database', async () => {
  const all = rows(300).map((row, i) => ({ ...row, rating: 1000 + 10 * (i % 50) }));
  const chosen = await chosenOf(all);
  expect(chosen.length).toBeLessThan(200);
  expect(await chosenOf(all.toReversed())).toEqual(chosen);
});

test('of a position in two steps, it is always the same step that gets it', async () => {
  const easy = rows(30);
  const hard = easy.map((row) => ({ ...row, id: `twin of ${row.id}`, rating: 1600 }));
  for (const all of [
    [...easy, ...hard],
    [...hard, ...easy],
  ]) {
    const ratings = (await chosenOf(all)).map(({ rating }) => rating);
    // The easier one comes first and takes as many as it needs.
    expect(ratings).toEqual([...Array(20).fill(1500), ...Array(10).fill(1600)]);
  }
});

test.each([{ popularity: 89 }, { plays: 999 }, { deviation: 91 }])(
  'leaves out a puzzle with %o',
  async (flaw) => {
    const [first, ...others] = rows(3);
    expect(ids(await chosenOf([{ ...first!, ...flaw }, ...others]))).toEqual(['1', '2']);
  },
);

test('for puzzles that end in equality, fewer plays are enough', async () => {
  const themes = 'endgame equality';
  const all = [...rows(2, { themes, plays: 200 }), ...rows(2, { themes, plays: 199 }, 2)];
  expect(ids(await chosenOf(all))).toEqual(['0', '1']);
});

test('takes a position only once, even if it has several ids', async () => {
  const twins = rows(30).map((row) => ({ ...row, id: `twin of ${row.id}` }));
  const chosen = await chosenOf([...rows(30), ...twins]);
  expect(chosen).toHaveLength(20);
  expect(new Set(chosen.map(({ fen }) => fen)).size).toBe(20);
});

test('keeps every puzzle the app has had before, whatever has become of it', async () => {
  const all = rows(300);
  const before = ids(await chosenOf(all));
  const left = ids(all).filter((id) => !before.includes(id));
  // One is not good enough any more, the other would just not be drawn.
  const [spoilt, unlucky] = left;
  const now = all.map((row) => (row.id === spoilt ? { ...row, popularity: 10 } : row));
  const after = ids(await chosenOf(now, [spoilt!, unlucky!]));
  expect(after).toContain(spoilt);
  expect(after).toContain(unlucky);
  // They count like all others.
  expect(after).toHaveLength(20);
  await expect(chosenOf(now, ['gone'])).rejects.toThrow('gone');
});

test('puts them into packs of one area each, from easy to hard, none of them tiny', () => {
  const all = [
    ...rows(1, { rating: 400, themes: 'long' }),
    ...rows(200, { rating: 790, themes: 'long' }, 1),
    ...rows(200, { rating: 850, themes: 'long' }, 201),
    ...rows(299, { rating: 900, themes: 'long' }, 401),
    ...rows(100, { rating: 2700, themes: 'long' }, 700),
    ...rows(50, { rating: 400, themes: 'endgame' }, 800),
    ...rows(300, { rating: 1000, themes: 'fork' }, 900),
    ...rows(1, { rating: 2000, themes: 'fork' }, 1200),
  ];
  const packs = inPacks(all.toReversed());
  expect(packs.map(({ area, from, rows }) => [area, from, rows.length])).toEqual([
    // Too few are left at its end for a pack of their own.
    ['tactics', 0, 301],
    // Whatever is easier than the first full step belongs to the first pack.
    ['calculation', 0, 401],
    ['calculation', 900, 399],
    ['endgame', 0, 50],
  ]);
  for (const { rows } of packs) {
    const ratings = rows.map(({ rating }) => rating);
    expect(ratings).toEqual(ratings.toSorted((a, b) => a - b));
  }
});
