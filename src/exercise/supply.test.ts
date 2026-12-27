import { expect, test } from 'vitest';
import type { Area } from '../progress/result';
import { randomNumbers } from '../rating/simulated-player';
import type { Puzzle } from './puzzle';
import { Supply, type PackFile, type Wish } from './supply';
import { filesOf, supplyOf } from './supply.test-support';

const puzzle = (id: string, rating: number, area: Area = 'tactics', theme = 'fork'): Puzzle => ({
  id,
  fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
  moves: ['a1a8'],
  rating,
  deviation: 80,
  area,
  themes: [theme],
  source: { name: 'Test', url: 'https://example.org', license: 'CC0-1.0' },
});

/** Any puzzle on tactics with a rating of 1500. */
const wish: Wish = { areas: { tactics: 0 }, rating: 1500, fits: () => true, draw: () => 0 };

/** The same files, but they write down which of them are fetched. */
function watched(files: PackFile[]) {
  const fetched: string[] = [];
  const watchedFiles = files.map((file) => ({
    ...file,
    load() {
      fetched.push(`${file.area} ${file.from}`);
      return file.load();
    },
  }));
  return { supply: new Supply(watchedFiles), fetched };
}

test('finds the puzzle with the closest rating in the area', async () => {
  const supply = supplyOf([
    puzzle('too easy', 1480),
    puzzle('right', 1510),
    puzzle('too hard', 1520),
    puzzle('elsewhere', 1500, 'endgame'),
  ]);
  expect((await supply.closest(wish))?.id).toBe('right');
  expect((await supply.closest({ ...wish, rating: 1000 }))?.id).toBe('too easy');
  expect((await supply.closest({ ...wish, rating: 3000 }))?.id).toBe('too hard');
  expect(await supply.closest({ ...wish, areas: { strategy: 0 } })).toBeUndefined();
});

test('leaves out what does not fit, however far away the next one is', async () => {
  const supply = supplyOf([
    puzzle('near', 1500),
    puzzle('far', 2500, 'tactics', 'pin'),
    puzzle('further', 400, 'tactics', 'pin'),
  ]);
  const pins = { ...wish, fits: ({ themes }: Puzzle) => themes.includes('pin') };
  expect((await supply.closest(pins))?.id).toBe('far');
  expect(await supply.closest({ ...wish, fits: () => false })).toBeUndefined();
});

test('takes a puzzle from another area only if its own has none that is about as hard', async () => {
  const own = puzzle('own', 1580);
  const other = puzzle('other', 1500, 'endgame');
  const areas = { tactics: 0, endgame: 100 };
  expect((await supplyOf([own, other]).closest({ ...wish, areas }))?.id).toBe('own');
  const farther = puzzle('farther', 1620);
  expect((await supplyOf([farther, other]).closest({ ...wish, areas }))?.id).toBe('other');
});

test('a draw decides between puzzles that are about equally hard', async () => {
  const supply = supplyOf([puzzle('a', 1500), puzzle('b', 1540), puzzle('c', 1560)]);
  const drawn = (lucky: string) =>
    supply.closest({ ...wish, draw: ({ id }) => (id === lucky ? 0 : 0.99) });
  expect((await drawn('a'))?.id).toBe('a');
  expect((await drawn('b'))?.id).toBe('b');
  // That one is too hard for a draw to help.
  expect((await drawn('c'))?.id).toBe('a');
});

/** Many puzzles in all areas, from 600 to 2600. */
function many() {
  const random = randomNumbers(1);
  return Array.from({ length: 3000 }, (_, i) =>
    puzzle(
      `${i}`,
      Math.floor(600 + 2000 * random()),
      (['tactics', 'calculation', 'endgame'] as const)[i % 3],
      i % 50 === 0 ? 'rare' : 'fork',
    ),
  );
}

test('fetches only the packs in which there may be a closer one, and finds the same puzzle', async () => {
  const puzzles = many();
  const random = randomNumbers(2);
  let packs = 0;
  for (let i = 0; i < 200; i++) {
    const wanted: Wish = {
      areas: i % 2 ? { tactics: 0 } : { tactics: 0, calculation: 100, endgame: 100 },
      rating: 500 + 2200 * random(),
      fits: ({ themes }) => i % 4 > 1 || themes.includes('rare'),
      draw: ({ id }) => randomNumbers(1000 * i + Number(id))(),
    };
    // Looks at all of them.
    const distance = ({ rating, area }: Puzzle) =>
      Math.abs(rating - wanted.rating) + wanted.areas[area]!;
    const [best] = puzzles
      .filter((puzzle) => wanted.areas[puzzle.area] !== undefined && wanted.fits(puzzle))
      .map((puzzle) => ({ puzzle, far: distance(puzzle) + 50 * wanted.draw(puzzle) }))
      .sort((a, b) => a.far - b.far);
    const { supply, fetched } = watched(filesOf(puzzles));
    expect(await supply.closest(wanted)).toBe(best!.puzzle);
    if (i % 4 === 3) packs += fetched.length;
  }
  // With enough puzzles that fit, one pack is hardly ever too few.
  expect(packs / 50).toBeLessThan(1.5);
});

test('packs that are equally close are fetched at the same time', async () => {
  const files = filesOf([puzzle('a', 1500), puzzle('b', 1500, 'endgame')]);
  let waiting = 0;
  let release = () => {};
  const both = new Promise<void>((done) => (release = done));
  const supply = new Supply(
    files.map((file) => ({
      ...file,
      async load() {
        if (++waiting === 2) release();
        await both;
        return file.load();
      },
    })),
  );
  expect(await supply.closest({ ...wish, areas: { tactics: 0, endgame: 0 } })).toBeDefined();
});

test('a pack that has arrived is not fetched again, but one that has not is', async () => {
  let failing = true;
  let requests = 0;
  const load = async () => {
    requests++;
    if (failing) throw new Error('offline');
    return [puzzle('a', 1500)];
  };
  const supply = new Supply([{ area: 'tactics', from: 0, load }]);
  await expect(supply.closest(wish)).rejects.toThrow('offline');
  failing = false;
  expect((await supply.closest(wish))?.id).toBe('a');
  expect((await supply.closest(wish))?.id).toBe('a');
  expect(requests).toBe(2);
});

test('finds a puzzle again by its id, where its rating says', async () => {
  const puzzles = many();
  for (const wanted of puzzles.slice(0, 20)) {
    const { supply, fetched } = watched(filesOf(puzzles));
    expect(await supply.find(wanted)).toBe(wanted);
    expect(fetched).toHaveLength(1);
  }
});

test('finds a puzzle that is rated differently by now, but none that is gone', async () => {
  const { supply } = watched(filesOf([puzzle('a', 1500), puzzle('b', 1700)]));
  expect((await supply.find({ id: 'a', area: 'tactics', rating: 1750 }))?.rating).toBe(1500);
  expect(await supply.find({ id: 'c', area: 'tactics', rating: 1500 })).toBeUndefined();
  expect(await supply.find({ id: 'a', area: 'opening', rating: 1500 })).toBeUndefined();
});
