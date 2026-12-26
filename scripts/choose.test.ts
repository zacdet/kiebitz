import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Pack } from '../src/exercise/puzzle.ts';
import { choose } from './choose.ts';

const file = new URL('../content/puzzles/lichess.json', import.meta.url);
const pack = JSON.parse(readFileSync(file, 'utf8')) as Pack;
/** The puzzles of the app, 30 for every step of every area, each just good enough. */
const rows = pack.puzzles.map((puzzle) => ({
  ...puzzle,
  deviation: 90,
  popularity: 90,
  plays: 1000,
  openings: '',
}));

test('chooses the same puzzles whatever the order of the database', async () => {
  const chosen = await choose(rows, 5);
  expect(chosen).toHaveLength(150);
  expect(await choose(rows.toReversed(), 5)).toEqual(chosen);
});

test.each([{ popularity: 89 }, { plays: 999 }, { deviation: 91 }])(
  'leaves out a puzzle with %o',
  async (flaw) => {
    const [easiest] = await choose(rows, 5);
    const spoilt = rows.map((row) => (row.id === easiest!.id ? { ...row, ...flaw } : row));
    expect((await choose(spoilt, 5)).map(({ id }) => id)).not.toContain(easiest!.id);
  },
);

test('takes a position only once, even if it has several ids', async () => {
  const twins = rows.map((row) => ({ ...row, id: `${row.id}-twin` }));
  const chosen = await choose([...rows, ...twins], 20);
  expect(new Set(chosen.map(({ fen }) => fen)).size).toBe(600);
});

test('does not settle for fewer puzzles than wanted', async () => {
  await expect(choose(rows, 31)).rejects.toThrow('Only 30 good puzzles for tactics 600');
});
