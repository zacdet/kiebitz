import { expect, test, type Page } from '@playwright/test';
import { firstFile } from '../src/progress/storage.checks';
import { solveOwnPuzzle } from './support/own-puzzles';
import { readIn, save } from './support/progress';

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
  await backToStart(page, 4);
  await expect(reminder(page)).toBeVisible();

  // It does not nag.
  await page.reload();
  await showsOnStart(page, 4);
  await expect(reminder(page)).toBeHidden();
  await page.clock.fastForward(8 * DAY);
  await page.reload();
  await expect(reminder(page)).toBeVisible();

  // Whoever saves without being asked knows about it.
  await page.clock.fastForward(6 * DAY);
  await reminder(page).getByRole('link').click();
  await save(page);
  await page.clock.fastForward(6 * DAY);
  await backToStart(page, 4);
  await expect(reminder(page)).toBeHidden();
  await page.clock.fastForward(2 * DAY);
  await page.reload();
  await expect(reminder(page)).toBeVisible();
});

test('a clock that was wrong once does not silence it', async ({ page }) => {
  await lastingStorage(page, false);
  await page.clock.install({ time: '2036-01-01' });
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page, 4);
  await expect(reminder(page)).toBeVisible();
  await page.clock.setSystemTime('2026-01-01');
  await page.reload();
  await expect(reminder(page)).toBeVisible();
});

test('the reminder stays while somebody solves puzzles in another window', async ({ page }) => {
  await lastingStorage(page, false);
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page, 4);
  await expect(reminder(page)).toBeVisible();

  const other = await page.context().newPage();
  await other.goto('./#progress');
  await readIn(other, firstFile.replace('"id":"a1"', '"id":"b1"'));
  await expect(other.getByRole('status')).toHaveText('New results: 1');
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await showsOnStart(page, 5);
  await expect(reminder(page)).toBeVisible();
});

test('with lasting storage, it does not', async ({ page }) => {
  await lastingStorage(page, true);
  await page.goto('./#progress');
  await readIn(page, firstFile);
  await backToStart(page, 4);
  await expect.poll(() => asked(page)).toBe(1);
  await expect(reminder(page)).toBeHidden();
  await page.reload();
  await showsOnStart(page, 4);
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
  await expect(page.getByText('Solved today: 2')).toBeVisible();
  expect(await asked(page)).toBe(0);
  await page.clock.fastForward(8 * DAY);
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
  await backToStart(page, 0);
  await expect(reminder(page)).toBeHidden();
  await expect(offer(page)).toBeHidden();
  expect(await asked(page)).toBe(0);
});

test('an app in the Dock that has no progress yet offers to read it in', async ({ page }) => {
  await lastingStorage(page, true);
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      matchMedia(query === '(display-mode: standalone)' ? 'all' : query);
  });
  await page.goto('./');
  await offer(page).getByRole('link').click();
  await readIn(page, firstFile);
  await backToStart(page, 4);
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

for (const [width, height] of [
  [360, 640],
  [1280, 720],
] as const) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } });

    test('there is room for the reminder', async ({ page }) => {
      await lastingStorage(page, false);
      await page.goto('./#progress');
      await readIn(page, firstFile);
      // German has the longer words.
      await page.getByRole('button', { name: 'Deutsch' }).click();
      await page.getByRole('link', { name: 'Freibauer' }).click();
      const text = page.getByText('Dein Browser kann deinen Fortschritt löschen.');
      await expect(text).toBeInViewport({ ratio: 1 });
      const outside = await page.evaluate(() => {
        const { scrollHeight, clientHeight } = document.documentElement;
        return scrollHeight - clientHeight;
      });
      expect(outside).toBe(0);
    });
  });
}

/** From the next page on, the browser gives this answer when it is asked to keep things for good. */
async function lastingStorage(page: Page, answer: boolean): Promise<void> {
  await page.addInitScript((answer) => {
    const window = globalThis as unknown as { asked: number };
    window.asked = 0;
    StorageManager.prototype.persist = async () => {
      window.asked++;
      if (answer) sessionStorage.setItem('lasting', 'yes');
      return answer;
    };
    // Without being asked, it promises nothing. Its promise outlasts the page.
    StorageManager.prototype.persisted = async () => sessionStorage.getItem('lasting') === 'yes';
  }, answer);
}

/** How often the page has asked for that since it was loaded. */
const asked = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { asked: number }).asked);

/** Goes to the start page. As soon as it shows how much was solved, it has had a look at it. */
async function backToStart(page: Page, solved: number): Promise<void> {
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await showsOnStart(page, solved);
}

/** Only on the start page, the numbers are a link. */
const showsOnStart = (page: Page, solved: number) =>
  expect(page.getByRole('link', { name: `In total: ${solved}` })).toBeVisible();
