import { expect, test, type Page } from '@playwright/test';
import { playedAt } from '../src/home/played.test-support';
import { toFile } from '../src/progress/file';
import { firstFile } from '../src/progress/storage.checks';
import { longGames } from './support/game';
import { goodStart, suggests, suggestsSomething } from './support/home';
import { solveOwnPuzzle } from './support/own-puzzles';
import { lastingStorage, readIn, save } from './support/progress';
import { putIntoDock } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60 * 1000;

const reminder = (page: Page) => page.getByText('Your browser may delete your progress.');
const offer = (page: Page) => page.getByText('Already practised in the browser?');

test('without lasting storage, the start page reminds of saving now and then', async ({ page }) => {
  await lastingStorage(page, false);
  await page.clock.install();
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page);
  await expect(reminder(page)).toBeVisible();

  // It does not nag.
  await page.reload();
  await suggestsSomething(page);
  await expect(reminder(page)).toBeHidden();
  await page.clock.fastForward(8 * DAY);
  await page.reload();
  await expect(reminder(page)).toBeVisible();

  // Whoever saves without being asked knows about it.
  await page.clock.fastForward(6 * DAY);
  await reminder(page).getByRole('link').click();
  await save(page);
  await page.clock.fastForward(6 * DAY);
  await backToStart(page);
  await expect(reminder(page)).toBeHidden();
  await page.clock.fastForward(2 * DAY);
  await page.reload();
  await expect(reminder(page)).toBeVisible();
});

test('it also comes for whoever has only played games', async ({ page }) => {
  await lastingStorage(page, false);
  await page.goto('./#progress');
  await readIn(page, toFile([], longGames(1)));
  await expect(page.getByRole('status')).toHaveText('New or continued games: 1');
  await backToStart(page);
  await expect(reminder(page)).toBeVisible();
});

test('the question before the test does not hide it from them either', async ({ page }) => {
  await lastingStorage(page, false);
  await putIntoDock(page);
  await page.goto('./#play');
  await page.getByRole('button', { name: 'Begin the game' }).click();
  await expect(page.getByRole('button', { name: 'Resign' })).toBeVisible();
  // The browser is asked for lasting storage first, as with a result.
  await expect.poll(() => asked(page)).toBe(1);
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Skip the test' })).toBeVisible();
  await expect(reminder(page)).toBeVisible();
  await expect(offer(page)).toBeHidden();
});

test('a clock that was wrong once does not silence it', async ({ page }) => {
  await lastingStorage(page, false);
  await page.clock.install({ time: '2036-01-01' });
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page);
  await expect(reminder(page)).toBeVisible();
  await page.clock.setSystemTime('2026-01-01');
  await page.reload();
  await expect(reminder(page)).toBeVisible();
});

test('the reminder stays while somebody solves puzzles in another window', async ({ page }) => {
  await lastingStorage(page, false);
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page);
  await expect(reminder(page)).toBeVisible();

  const other = await page.context().newPage();
  await other.goto('./#progress');
  // The last one in the first file was an exercise. After this, something else is next.
  const round = playedAt(Date.now(), { kind: 'mixed', round: 'mixed' }, { tactics: [1, 1] });
  await readIn(other, toFile(round));
  await expect(other.getByRole('status')).toHaveText('New results: 1');
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await suggests(page, ...goodStart);
  await expect(reminder(page)).toBeVisible();
});

test('with lasting storage, it does not', async ({ page }) => {
  await lastingStorage(page, true);
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page);
  await expect.poll(() => asked(page)).toBe(1);
  await expect(reminder(page)).toBeHidden();
  await page.reload();
  await suggestsSomething(page);
  await expect(reminder(page)).toBeHidden();
});

test('the browser is asked for it with the first result, and once a week at most', async ({
  page,
}) => {
  await lastingStorage(page, false);
  await page.clock.install();
  await page.goto('./#puzzle');
  await solveOwnPuzzle(page);
  await expect.poll(() => asked(page)).toBe(1);

  // Some browsers pass the question on to the player, who should not have to answer all the time.
  await page.reload();
  await solveOwnPuzzle(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByText('Solved today: 2')).toBeVisible();
  expect(await asked(page)).toBe(0);
  await page.clock.fastForward(8 * DAY);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
  await expect.poll(() => asked(page)).toBe(1);
});

test('without progress, there is nothing to remind of and nothing to ask for', async ({ page }) => {
  await lastingStorage(page, false);
  // Looking at a puzzle is not a result yet, and in this file there is none.
  await page.goto('./#puzzle');
  await expect(page.getByRole('status')).toContainText('Find the best move');
  await page.goto('./#progress');
  await readIn(page, JSON.stringify({ ...JSON.parse(firstFile), results: [] }));
  await expect(page.getByRole('status')).toHaveText('Nothing new in this file');
  await backToStart(page);
  await expect(reminder(page)).toBeHidden();
  await expect(offer(page)).toBeHidden();
  expect(await asked(page)).toBe(0);
});

test('an app in the Dock that has no progress yet offers to read it in', async ({ page }) => {
  await lastingStorage(page, true);
  await putIntoDock(page);
  // The first thing to see there is the question before the test.
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Skip the test' })).toBeVisible();
  await expect(offer(page)).toBeVisible();
  await backToStart(page);
  await offer(page).getByRole('link').click();
  // Without a round, the question still comes first after that.
  const file = JSON.parse(firstFile);
  const results = file.results.filter(({ kind }: { kind: string }) => kind === 'free');
  await readIn(page, JSON.stringify({ ...file, results }));
  await backToStart(page);
  await expect(offer(page)).toBeHidden();
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Skip the test' })).toBeVisible();
  await expect(offer(page)).toBeHidden();
});

test('put into the Dock, the website is an app of its own', async ({ page }) => {
  await page.goto('./');
  const address = await page
    .locator('link[rel=manifest]')
    .evaluate((link: HTMLLinkElement) => link.href);
  const manifest = await (await page.request.get(address)).json();
  expect(manifest.name).toBe('Freibauer');
  // Only with this, Safari lets the page know that it is in the Dock.
  expect(manifest.display).toBe('standalone');
  expect(new URL(manifest.start_url, address).href).toBe(page.url());
  for (const { src } of manifest.icons) {
    expect(await page.request.get(new URL(src, address).href)).toBeOK();
  }
});

/** How often the page has asked for that since it was loaded. */
const asked = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { asked: number }).asked);

/** Goes to the start page and waits until it has had a look at the progress. */
async function backToStart(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await suggestsSomething(page);
}
