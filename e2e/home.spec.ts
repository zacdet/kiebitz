import { expect, test, type Page } from '@playwright/test';
import { playedAt } from '../src/home/played.test-support';
import type { Occasion } from '../src/progress/result';
import { piecesOnBoard, ScreenBoard, START } from './support/board';
import { openHome, otherLinks, suggests, suggestsSomething } from './support/home';
import { blockStorage, keep, keepStorageBusy, lastingStorage } from './support/progress';
import { answer, servePuzzles } from './support/round';
import { tab } from './support/tabs';
import { everythingFits, everythingInReach, putIntoDock } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/** What is next, as soon as that is clear, and its other links */
const links = (page: Page) => page.getByRole('main').getByRole('link');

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

for (const reminder of [false, true]) {
  test(`everything fits, ${reminder ? 'with' : 'without'} a reminder`, async ({ page }) => {
    await openLongest(page, reminder);
    await everythingInReach(page, '#start');
  });
}

test('everything fits for a new player who has opened the app from the Dock', async ({ page }) => {
  await putIntoDock(page);
  await page.goto('./#start');
  await suggestsSomething(page);
  await expect(page.getByText('Already practised in the browser?')).toBeVisible();
  await everythingInReach(page, '#start');
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    test.use({ viewport });

    test('the board is empty until the suggestion comes, and nothing moves then', async ({
      page,
    }) => {
      await openLongest(page, false);
      await page.getByRole('button', { name: 'Deutsch' }).click();
      await page.getByRole('link', { name: 'Quellen' }).click();
      const storage = await page.evaluateHandle(keepStorageBusy);
      await tab(page, 'Start').click();
      const places = async () => [
        await page.locator('.picture').boundingBox(),
        await page.getByRole('link', { name: 'Quellen' }).boundingBox(),
      ];
      const pieces = page.locator('cg-board piece');
      await expect(links(page)).toHaveCount(otherLinks.length);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      const before = await places();
      await expect(pieces).toHaveCount(0);
      const glided = await page.evaluateHandle(watchPieces);
      await storage.evaluate(({ release }) => release());
      await suggests(
        page,
        'Rechnen: Schwere Stellungen ohne Hinweis',
        'Endspiel lief zuletzt gut, jetzt ist etwas anderes dran.',
      );
      await expect(pieces).not.toHaveCount(0);
      const board = await page.locator('cg-board').boundingBox();
      expect(board).toEqual(before[0]);
      expect(await places()).toEqual(before);

      // Another suggestion brings another picture, and that does not glide there either.
      const exercise = await page.evaluate(piecesOnBoard, false);
      const other = await page.context().newPage();
      // Both speak the same language, and this one is to read in the file in English.
      await other.goto('./#progress');
      await other.getByRole('button', { name: 'English' }).click();
      await keep(other, [...playedAt(Date.now(), practised('noHint'), { calculation: [6, 10] })]);
      await page.evaluate(() => dispatchEvent(new Event('focus')));
      await expect(page.locator('#next')).toHaveText('Gemischte Runde');
      expect(exercise).not.toBe(START);
      await new ScreenBoard(page).shows(START);
      // So long would a piece be on its way.
      await page.waitForTimeout(300);
      expect(await places()).toEqual(before);
      expect(await glided.evaluate(({ stop }) => stop())).toEqual([]);
    });

    test('the button stays in its place when another reason is shorter', async ({ page }) => {
      await page.goto('./#start');
      await suggestsSomething(page);
      const why = page.locator('#why');
      const seen = [];
      // Hardly any reason is longer than eight such words.
      for (const words of [2, 8]) {
        await why.evaluate((why, words) => (why.textContent = 'reason '.repeat(words)), words);
        const { height } = (await why.boundingBox())!;
        const button = (await links(page).first().boundingBox())!;
        // Browsers round what they add up.
        seen.push({ height, button: Math.round(button.y) });
      }
      // One line, and then two
      expect(Math.round(seen[1]!.height / seen[0]!.height)).toBe(2);
      expect(seen[1]!.button).toBe(seen[0]!.button);
    });

    test('everything is in the same place with a message as without', async ({ page, browser }) => {
      const places = async (page: Page) => [
        await page.locator('cg-board').boundingBox(),
        await page.getByRole('link', { name: 'Sources' }).boundingBox(),
      ];
      await openLongest(page, false);
      const without = await places(page);
      const { baseURL } = test.info().project.use;
      for (const [prepare, message] of [
        [(page: Page) => lastingStorage(page, false), 'Your browser may delete your progress.'],
        [(page: Page) => page.addInitScript(blockStorage), 'Not saved'],
      ] as const) {
        const other = await browser.newPage({ baseURL, viewport, deviceScaleFactor: 1 });
        await prepare(other);
        if (message === 'Not saved') {
          await servePuzzles(other);
          await other.goto('./#mixed');
          await answer(other, () => true);
          await tab(other, 'Start').click();
        } else {
          await openHome(other, longest());
        }
        // The page before may have had a message as well.
        await suggestsSomething(other);
        await expect(other.getByText(message)).toBeVisible();
        expect(await places(other), message).toEqual(without);
        // It stands below the suggestion.
        const [button, below] = [links(other).first(), other.getByText(message)];
        const end = ({ y, height }: { y: number; height: number }) => y + height;
        expect((await below.boundingBox())!.y).toBeGreaterThanOrEqual(
          end((await button.boundingBox())!),
        );
        await other.close();
      }
    });
  });
}

test('the board is only a picture', async ({ page }) => {
  await page.goto('./#start');
  await suggestsSomething(page);
  const board = new ScreenBoard(page);
  await board.shows(START);
  await board.drag('e2', 'e4');
  await board.click('e5', 'right');
  await board.shows(START);
  expect(await board.drawings()).toEqual([]);
});

test('the browser finds nothing wrong with a board that changes its size', async ({ page }) => {
  await page.addInitScript(() => {
    const errors: string[] = [];
    Object.assign(globalThis, { errors });
    addEventListener('error', ({ message }) => errors.push(message));
  });
  await openLongest(page, true);
  await everythingFits(page, '#start');
  const errors = await page.evaluate(() => (globalThis as unknown as { errors: string[] }).errors);
  expect(errors).toEqual([]);
});

/** Runs in the page: remembers every piece that is between two squares in any frame. */
function watchPieces() {
  const found = new Set<string>();
  let goesOn = true;
  const look = () => {
    const board = document.querySelector('cg-board');
    if (board) {
      const { x, y, width } = board.getBoundingClientRect();
      for (const piece of board.querySelectorAll('piece')) {
        const box = piece.getBoundingClientRect();
        const [file, rank] = [((box.x - x) / width) * 8, ((box.y - y) / width) * 8];
        const isOff = [file, rank].some((one) => Math.abs(one - Math.round(one)) > 0.05);
        if (isOff) found.add(`${piece.className} at ${file.toFixed(2)}, ${rank.toFixed(2)}`);
      }
    }
    if (goesOn) requestAnimationFrame(look);
  };
  look();
  return { stop: () => ((goesOn = false), [...found]) };
}
