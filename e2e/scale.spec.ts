import { expect, test, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { greenPart } from './support/colours';
import { progressAfter } from './support/profile';
import { readIn } from './support/progress';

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
    areas: [2262, 2320, 2287],
  },
  {
    name: 'a very weak player',
    results: after12Rounds(500, 381),
    numbers: [400, 600, 800, 1000, 1200, 1400, 1600, 1800],
    start: 616,
    rating: 497,
    areas: [527, 481, 506],
  },
];

for (const { name, results, numbers, start, rating, areas } of players) {
  test(`${name} sees the whole range and the way there on the profile`, async ({ page }) => {
    await keep(page, results);
    await page.goto('./#profile');
    const ratingAt = await showsRange(page, numbers, rating);
    const trail = await page
      .getByRole('img', { name: 'Start' })
      .locator('polyline')
      .evaluate((line: SVGPolylineElement) => {
        const onScreen = line.getScreenCTM()!;
        return [...line.points].map((point) => point.matrixTransform(onScreen).x);
      });
    expect(Math.abs(ratingAt(trail.at(0)!) - start)).toBeLessThan(5);
    expect(Math.abs(ratingAt(trail.at(-1)!) - rating)).toBeLessThan(5);
  });

  test(`${name} sees the whole range and every area on the outcome`, async ({ page }) => {
    await keep(page, results);
    await openOutcome(page, { round: '12', count: 10 });
    const ratingAt = await showsRange(page, numbers, rating);
    const dots = page.locator('.line .place');
    // There are no puzzles on strategy for this player.
    await expect(dots).toHaveCount(3);
    for (const [i, dot] of (await dots.all()).entries()) {
      const { x, width } = (await dot.boundingBox())!;
      expect(Math.abs(ratingAt(x + width / 2) - areas[i]!)).toBeLessThan(5);
    }
  });
}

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
    await expect(page.locator('.rank span').first()).toHaveText('600');
    await expect(page.getByText(meaning)).toBeHidden();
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

/** Goes to the outcome of a round that had so many puzzles. */
async function openOutcome(page: Page, over: { round: string; count: number }): Promise<void> {
  await page.goto('./#mixed');
  // This is how the page remembers which round is over.
  await page.evaluate((over) => history.replaceState(over, ''), over);
  await page.reload();
}

/**
 * Checks the numbers on the rank, and that the pawn and the whole green strip are where these
 * numbers put a rating of ± 61. Returns which rating a place on the screen stands for.
 */
async function showsRange(page: Page, numbers: number[], rating: number) {
  await expect(page.getByRole('definition').first()).toContainText(`${rating} ± 61`);
  await expect(page.getByText(meaning)).toBeVisible();
  const squares = page.locator('.rank span');
  await expect(squares).toHaveText(numbers.map(String));
  const [first, second] = [await squares.nth(0).boundingBox(), await squares.nth(1).boundingBox()];
  const pixel = (numbers[1]! - numbers[0]!) / (second!.x - first!.x);
  const ratingAt = (x: number) => numbers[0]! + (x - first!.x) * pixel;

  const pawn = (await page.locator('piece.pawn').boundingBox())!;
  expect(Math.abs(ratingAt(pawn.x + pawn.width / 2) - rating)).toBeLessThan(5);
  const { x, y, width } = (await page.locator('.rank').boundingBox())!;
  // Along its upper edge, there is neither a number nor the pawn.
  const edge = { x: Math.ceil(x), y: Math.ceil(y), width: Math.floor(width), height: 2 };
  const strip = await greenPart(page, edge);
  // Every pixel is worth five points.
  expect(Math.abs(ratingAt(strip.from) - (rating - 61))).toBeLessThan(10);
  expect(Math.abs(ratingAt(strip.to) - (rating + 61))).toBeLessThan(10);
  return ratingAt;
}
