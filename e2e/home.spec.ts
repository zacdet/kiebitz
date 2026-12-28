import { expect, test, type Page } from '@playwright/test';
import { playedAt } from '../src/home/played.test-support';
import type { Occasion } from '../src/progress/result';
import { openHome, otherLinks, suggests, suggestsSomething } from './support/home';
import { keepStorageBusy, lastingStorage } from './support/progress';
import { everythingFits, largeLettersFit, putIntoDock, wideLetters } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

const links = (page: Page) => page.getByRole('navigation').getByRole('link');

const hoursAgo = (hours: number) => Date.now() - hours * 60 * 60 * 1000;
const practised = (exercise: string): Occasion => ({ kind: 'exercise', round: exercise, exercise });

/** Results for which the button and the sentence below it need about as much room as they ever do. */
const longest = () => [
  ...playedAt(hoursAgo(5), practised('longLines'), { calculation: [1, 1] }),
  ...playedAt(hoursAgo(4), practised('quietMoves'), { calculation: [1, 1] }),
  ...playedAt(hoursAgo(3), practised('pawnEndgames'), { endgame: [10, 10] }),
  ...playedAt(hoursAgo(2), practised('rookEndgames'), { endgame: [10, 10] }),
  ...playedAt(
    hoursAgo(1),
    { kind: 'mixed', round: 'mixed' },
    { tactics: [16, 24], calculation: [14, 24], endgame: [4, 24] },
    2000,
  ),
];

/** Opens the start page with these results. */
async function openLongest(page: Page, reminder: boolean): Promise<void> {
  await lastingStorage(page, !reminder);
  await openHome(page, longest());
  await suggests(
    page,
    'Calculation: Hard positions without a hint',
    'Endgame went well lately, so now it is something else.',
  );
  const text = page.getByText('Your browser may delete your progress.');
  await expect(text).toBeVisible({ visible: reminder });
}

/** Checks that nobody has to scroll, whatever the language and the letters are. */
async function fits(page: Page): Promise<void> {
  await everythingFits(page);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await everythingFits(page);
  await page.addStyleTag({ content: wideLetters });
  await everythingFits(page);
  await largeLettersFit(page);
}

for (const reminder of [false, true]) {
  test(`everything fits, ${reminder ? 'with' : 'without'} a reminder`, async ({ page }) => {
    await openLongest(page, reminder);
    await fits(page);
  });
}

test('everything fits for a new player who has opened the app from the Dock', async ({ page }) => {
  await putIntoDock(page);
  await page.goto('./#start');
  await suggestsSomething(page);
  await expect(page.getByText('Already practised in the browser?')).toBeVisible();
  await fits(page);
});

test('everything fits with one more link, even with a reminder', async ({ page }) => {
  await openLongest(page, true);
  await page.evaluate(() => {
    const links = document.querySelector('nav')!;
    links.append(links.lastElementChild!.cloneNode(true));
  });
  await fits(page);
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test(`nothing moves when the suggestion comes: ${viewport.width} x ${viewport.height} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openLongest(page, false);
    await page.getByRole('button', { name: 'Deutsch' }).click();
    await page.addStyleTag({ content: wideLetters });
    await links(page).filter({ hasText: 'Quellen' }).click();
    const storage = await page.evaluateHandle(keepStorageBusy);
    await page.getByRole('link', { name: 'Freibauer' }).click();
    const places = async () => [
      await page.locator('cg-board').boundingBox(),
      await page.getByRole('navigation').boundingBox(),
    ];
    // As soon as the page is there, a large board becomes smaller in the first frame.
    await expect(links(page)).toHaveCount(otherLinks.length);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const before = await places();
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(otherLinks.length);
    await storage.evaluate(({ release }) => release());
    await suggests(
      page,
      'Rechnen: Schwere Stellungen ohne Hinweis',
      'Endspiel lief zuletzt gut, jetzt ist etwas anderes dran.',
    );
    expect(await places()).toEqual(before);
  });
}

test('the board is as large as with a puzzle where the window is high enough', async ({ page }) => {
  const board = async () => (await page.locator('cg-board').boundingBox())!;
  await openLongest(page, false);
  await page.setViewportSize({ width: 1280, height: 1080 });
  await expect.poll(async () => (await board()).width).toBe(768);
  const before = await board();
  await links(page).filter({ hasText: 'Solve a puzzle' }).click();
  await expect(page.getByRole('status')).toContainText('Find the best move');
  expect(await board()).toEqual(before);
});

test('the board does not stay small when the window becomes larger again', async ({ page }) => {
  await openLongest(page, false);
  // Two boxes that stand side by side only where the board is wide enough
  await page.evaluate(() => {
    const box = document.createElement('span');
    box.style.cssText = 'display: inline-block; width: 22rem; height: 2rem';
    document.querySelector('nav')!.after(box, box.cloneNode());
  });
  /** How large the board is in each of these windows, one after the other, and where the boxes are */
  const boardIn = async (heights: number[]) => {
    const sizes: Record<number, { board: number; sideBySide: boolean }> = {};
    for (const height of heights) {
      await page.setViewportSize({ width: 1280, height });
      sizes[height] = await page.evaluate(async () => {
        // By the second frame, everything has found its place.
        for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
        const [one, other] = document.querySelectorAll<HTMLElement>('nav ~ span');
        return {
          board: document.querySelector('cg-board')!.clientWidth,
          sideBySide: one!.offsetTop === other!.offsetTop,
        };
      });
    }
    return sizes;
  };
  const heights = Array.from({ length: 16 }, (_, i) => 800 + 20 * i);
  const before = await boardIn(heights.toReversed());
  // Somewhere in between, they begin to need a second line.
  const boxes = Object.values(before).map(({ sideBySide }) => sideBySide);
  expect(new Set(boxes)).toEqual(new Set([true, false]));
  expect(await boardIn(heights)).toEqual(before);
});

test('the browser finds nothing wrong with a board that changes its size', async ({ page }) => {
  await page.addInitScript(() => {
    const errors: string[] = [];
    Object.assign(globalThis, { errors });
    addEventListener('error', ({ message }) => errors.push(message));
  });
  await openLongest(page, true);
  await everythingFits(page);
  const errors = await page.evaluate(() => (globalThis as unknown as { errors: string[] }).errors);
  expect(errors).toEqual([]);
});

test('a puzzle has the whole window, however much the start page needs', async ({ page }) => {
  const width = async () => (await page.locator('cg-board').boundingBox())!.width;
  await openLongest(page, true);
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect.poll(width).toBeLessThan(400);
  await links(page).filter({ hasText: 'Solve a puzzle' }).click();
  await expect(page.getByRole('status')).toContainText('Find the best move');
  expect(await width()).toBe(400);
});
