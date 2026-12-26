import { expect, test, type Page } from '@playwright/test';
import { readIn, save } from './support/progress';
import { openPuzzle } from './support/puzzle';

test('what was solved is still there after a restart, and can be saved and read in', async ({
  page,
}) => {
  await solve(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await shows(page, { today: 1, total: 1 });
  await page.reload();
  await shows(page, { today: 1, total: 1 });

  await page.getByRole('link', { name: 'Solved today' }).click();
  const { name, content } = await save(page);
  expect(name).toMatch(/^freibauer-\d{4}-\d\d-\d\d\.json$/);

  await forget(page);
  await page.reload();
  await shows(page, { today: 0, total: 0 });
  await readIn(page, content);
  await expect(page.getByRole('status')).toHaveText('New results: 1');
  await shows(page, { today: 1, total: 1 });
  await readIn(page, content);
  await expect(page.getByRole('status')).toHaveText('Nothing new in this file');
  await shows(page, { today: 1, total: 1 });
});

test('an attempt is recorded once, and what happens after it does not count', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await page.clock.fastForward('10:00');
  await board.drag('f4', 'e2');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2');
  await page.clock.fastForward('10:00');
  await board.drag('e2', 'd4');
  await expect(page.getByRole('status')).toHaveText('Not solved');
  await page.clock.fastForward('10:00');
  await page.goto('./#progress');
  await shows(page, { today: 0, total: 0 });

  const { results } = JSON.parse((await save(page)).content);
  expect(results).toEqual([
    {
      version: 1,
      id: expect.any(String),
      device: expect.any(String),
      time: expect.any(Number),
      kind: 'free',
      puzzle: { id: 'y0Utw', rating: 700, deviation: 80, area: 'tactics' },
      solved: false,
      duration: expect.any(Number),
    },
  ]);
  const minutes = results[0].duration / 60_000;
  expect(minutes).toBeGreaterThan(20);
  expect(minutes).toBeLessThan(21);
});

test('two windows keep what is solved in both of them', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([solve(page), solve(other)]);
  for (const window of [page, other]) {
    await window.getByRole('link', { name: 'Freibauer' }).click();
    await shows(window, { today: 2, total: 2 });
  }

  // Whoever returns to a window finds what has happened meanwhile, in the other one as well.
  await other.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solve(other);
  await returnTo(page);
  await shows(page, { today: 3, total: 3 });
  await page.clock.fastForward('24:00:00');
  await returnTo(page);
  await shows(page, { today: 0, total: 3 });
});

test('a file that cannot be read in changes nothing and says why', async ({ page }) => {
  await page.goto('./#progress');
  for (const [content, message] of [
    ['{"app": "freibauer", "version": 1, "results": [', 'The file is damaged'],
    ['{"app": "freibauer", "version": 2}', 'This file needs a newer version'],
  ] as const) {
    await readIn(page, content);
    await expect(page.getByRole('status')).toContainText(message);
    await shows(page, { today: 0, total: 0 });
  }
});

test('where nothing can be kept, the player can still solve puzzles', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('The storage is blocked', 'SecurityError');
    };
  });
  await solve(page);
  await expect(page.getByRole('alert')).toHaveText('Your progress cannot be saved here');
  await page.goto('./#progress');
  await shows(page, { today: '–', total: '–' });
  await page.getByRole('button', { name: 'Save as a file' }).click();
  await expect(page.getByRole('status')).toContainText('That did not work');
  expect(errors).toEqual([]);
});

test('what other websites keep under the same address stays as it is', async ({ page }) => {
  await page.goto('./#sources');
  await page.evaluate(() => {
    localStorage.setItem('other', 'theirs');
    return new Promise((resolve) => {
      const request = indexedDB.open('other', 3);
      request.onupgradeneeded = () => request.result.createObjectStore('results').add('theirs', 1);
      request.onsuccess = () => resolve(request.result.close());
    });
  });

  await solve(page);
  await page.goto('./#progress');
  await readIn(page, (await save(page)).content);
  await shows(page, { today: 1, total: 1 });
  const kept = await page.evaluate(async () => {
    const theirs = await new Promise((resolve) => {
      indexedDB.open('other').onsuccess = ({ target }) => {
        const database = (target as IDBOpenDBRequest).result;
        const request = database.transaction('results').objectStore('results').getAll();
        request.onsuccess = () => resolve(request.result);
      };
    });
    const databases = await indexedDB.databases();
    return { ...localStorage, theirs, databases: databases.map(({ name }) => name).sort() };
  });
  expect(kept).toEqual({ other: 'theirs', theirs: ['theirs'], databases: ['freibauer', 'other'] });
});

/** Opens a puzzle and solves it. */
async function solve(page: Page): Promise<void> {
  const board = await openPuzzle(page, 'twoMates');
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  await board.drag('e3', 'c5');
  await expect(page.getByRole('status')).toHaveText('Solved');
}

/** Checks the numbers on the page. */
async function shows(page: Page, numbers: { today: number | '–'; total: number | '–' }) {
  await expect(page.getByText(`Solved today: ${numbers.today}`)).toBeVisible();
  await expect(page.getByText(`In total: ${numbers.total}`)).toBeVisible();
}

/** What happens when the player has the browser forget this website. */
const forget = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase('freibauer');
        request.onsuccess = resolve;
        request.onerror = request.onblocked = reject;
      }),
  );

/** The window comes to the front again. */
const returnTo = (page: Page) => page.evaluate(() => dispatchEvent(new Event('focus')));
