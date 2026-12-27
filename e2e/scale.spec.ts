import { expect, test, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { greenPart } from './support/colours';
import { pointsOf, progressAfter, progressOf } from './support/profile';
import { readIn } from './support/progress';
import { openOutcome } from './support/round';
import { nothingOutside } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

/** What is said about the green strip, on the profile as well as on the outcome */
const meaning = 'Your true strength is very likely somewhere in the green strip.';

// Another program has found these ratings, by a search for the most likely strength.
const players = [
  {
    name: 'a very strong player',
    results: after12Rounds(2300, 428),
    numbers: [800, 1000, 1200, 1400, 1600, 1800, 2000, 2200],
    start: 2212,
    rating: 2295,
    range: 61,
    areas: [2262, 2320, 2287],
  },
  {
    name: 'a very weak player',
    results: after12Rounds(500, 381),
    numbers: [400, 600, 800, 1000, 1200, 1400, 1600, 1800],
    start: 616,
    rating: 497,
    range: 61,
    areas: [527, 481, 506],
  },
];

for (const player of players) {
  test(`${player.name} sees the whole range and the way there on the profile`, async ({ page }) => {
    await keep(page, player.results);
    await page.goto('./#profile');
    const ratingAt = await showsRange(page, player);
    const line = (await pointsOf(page, 'polyline')).map(({ x }) => ratingAt(x));
    expect(Math.abs(line.at(0)! - player.start)).toBeLessThan(5);
    expect(Math.abs(line.at(-1)! - player.rating)).toBeLessThan(5);
    // Up at the rank, the strip around the line is as wide as the one there.
    const strip = await pointsOf(page, 'polygon');
    const top = Math.min(...strip.map(({ y }) => y));
    const [weakest, strongest] = strip.filter(({ y }) => y === top).map(({ x }) => ratingAt(x));
    expect(Math.abs(weakest! - (player.rating - player.range))).toBeLessThan(5);
    expect(Math.abs(strongest! - (player.rating + player.range))).toBeLessThan(5);
  });

  test(`${player.name} sees the whole range and every area on the outcome`, async ({ page }) => {
    await keep(page, player.results);
    await openOutcome(page, { round: '12', count: 10 });
    const ratingAt = await showsRange(page, player);
    const dots = page.locator('.line .place');
    // There are no puzzles on strategy for this player.
    await expect(dots).toHaveCount(3);
    for (const [i, dot] of (await dots.all()).entries()) {
      const { x, width } = (await dot.boundingBox())!;
      expect(Math.abs(ratingAt(x + width / 2) - player.areas[i]!)).toBeLessThan(5);
    }
  });
}

test('whoever misses every puzzle reads no number, and the range is everything from 0 to 400', async ({
  page,
}) => {
  // Even these are about the easiest there are.
  await keep(page, progressOf(Array(20).fill(-420), Array(10).fill(-420)));
  await page.goto('./#profile');
  await showsRangeFrom0();
  const trail = page.getByRole('img', { name: 'Start' });
  await expect(trail).toHaveAccessibleName('Start: below 400');
  await openOutcome(page, { round: '1', count: 10 });
  await showsRangeFrom0();

  async function showsRangeFrom0() {
    await expect(page.getByRole('definition').first()).toHaveText('below 400');
    await expect(page.getByText(meaning)).toBeVisible();
    await expect(squares(page)).toHaveText([0, 200, 400, 600, 800, 1000, 1200, 1400].map(String));
    const { left, ratingAt, pawn, strip } = await lookAtRank(page);
    expect(Math.abs(pawn.x - left)).toBeLessThan(1);
    expect(Math.abs(ratingAt(strip.from))).toBeLessThan(10);
    expect(Math.abs(ratingAt(strip.to) - 400)).toBeLessThan(10);
  }
});

test('nothing is said about a range that is longer than the scale', async ({ page }) => {
  // One puzzle that is far too easy says next to nothing.
  const [first] = players[0]!.results;
  const puzzle = { id: 'easy', rating: 800, deviation: 80, area: 'tactics' as const };
  await keep(page, [{ ...first!, puzzle, solved: true }]);
  await page.goto('./#profile');
  await saysNothing();
  await openOutcome(page, { round: '0', count: 1 });
  await saysNothing();

  async function saysNothing() {
    await expect(page.getByRole('definition').first()).toHaveText('1524 ± 920');
    await expect(squares(page).first()).toHaveText('600');
    await expect(page.getByText(meaning)).toBeHidden();
    // The strip ends where the rank does.
    await nothingOutside(page);
  }
});

/** What is kept of a player who is equally strong in every area, without any puzzles on strategy. */
function after12Rounds(strength: number, seed: number): Result[] {
  const strengths = { tactics: strength, calculation: strength, endgame: strength };
  return progressAfter(12, strengths, seed);
}

/** Reads a file with these results in. */
async function keep(page: Page, results: Result[]): Promise<void> {
  await page.goto('./#progress');
  await readIn(page, toFile(results));
  await expect(page.getByRole('status')).toHaveText(`New results: ${results.length}`);
}

/** The squares of the rank that the pawn stands on. Nothing else is just a number. */
const squares = (page: Page) => page.getByText(/^\d+$/);

/**
 * Where the rank begins on the screen, where the pawn is on it and from where to where it is green.
 * Going by the numbers in the squares, `ratingAt` says which rating a place stands for.
 */
async function lookAtRank(page: Page) {
  const [first, last] = [squares(page).first(), squares(page).last()];
  const { x: left } = (await first.boundingBox())!;
  const right = (await last.boundingBox())!;
  const width = right.x + right.width - left;
  const start = Number(await first.textContent());
  const pawn = (await page.locator('piece.pawn').boundingBox())!;
  // Along the upper edge of the rank, there is neither a number nor the pawn.
  const edge = { x: Math.ceil(left), y: Math.ceil(pawn.y), width: Math.floor(width), height: 2 };
  const strip = await greenPart(page, edge);
  return { left, pawn, strip, ratingAt: (x: number) => start + (1600 * (x - left)) / width };
}

/**
 * Checks the numbers on the rank, and that the pawn and the whole green strip are where these
 * numbers put them. Returns which rating a place on the screen stands for.
 */
async function showsRange(page: Page, player: (typeof players)[number]) {
  const { numbers, rating, range } = player;
  await expect(page.getByRole('definition').first()).toContainText(`${rating} ± ${range}`);
  await expect(page.getByText(meaning)).toBeVisible();
  await expect(squares(page)).toHaveText(numbers.map(String));
  const { ratingAt, pawn, strip } = await lookAtRank(page);
  expect(Math.abs(ratingAt(pawn.x + pawn.width / 2) - rating)).toBeLessThan(5);
  // Every pixel is worth five points.
  expect(Math.abs(ratingAt(strip.from) - (rating - range))).toBeLessThan(10);
  expect(Math.abs(ratingAt(strip.to) - (rating + range))).toBeLessThan(10);
  return ratingAt;
}
