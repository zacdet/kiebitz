import { expect, test, type Page } from '@playwright/test';
import type { Result } from '../src/progress/result';
import { readIn, save } from './support/progress';
import { openPuzzle } from './support/puzzle';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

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

test('every attempt is recorded once, with its puzzle and the time it took', async ({ page }) => {
  const board = await openPuzzle(page, 'fork', 'endgame');
  const status = page.getByRole('status');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await page.clock.fastForward('10:00');
  await board.drag('f4', 'e2');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2');
  await page.clock.fastForward('10:00');
  await board.drag('e2', 'd4');
  await expect(status).toHaveText('Not solved');
  // It is over. What the player does now takes no more of their time.
  await page.clock.fastForward('10:00');
  // Nor does the opponent, who takes ten minutes for the first move.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await page.clock.fastForward('10:00');
  await page.clock.resume();
  board.bottom = 'white';
  await board.shows('7k/1R6/5N2/p7/1p2P3/2p2K2/3q4/8');
  await page.clock.fastForward('05:00');
  await board.drag('b7', 'h7');
  await expect(status).toHaveText('Solved');

  await page.goto('./#progress');
  await shows(page, { today: 1, total: 1 });
  const results: Result[] = JSON.parse((await save(page)).content).results;
  for (const { duration } of results) expect(Number.isInteger(duration)).toBe(true);
  const inMinutes = results
    .sort((a, b) => a.time - b.time)
    .map((result) => ({ ...result, duration: Math.floor(result.duration / 60_000) }));
  const always = {
    version: 1,
    id: expect.any(String),
    device: results[0]!.device,
    time: expect.any(Number),
    kind: 'free',
  };
  expect(inMinutes).toEqual([
    {
      ...always,
      puzzle: { id: 'y0Utw', rating: 700, deviation: 86, area: 'tactics' },
      solved: false,
      duration: 20,
    },
    {
      ...always,
      puzzle: { id: '5SYDu', rating: 900, deviation: 94, area: 'endgame' },
      solved: true,
      duration: 5,
    },
  ]);
});

test('two windows keep what is solved in both of them', async ({ page, context }) => {
  const other = await context.newPage();
  await Promise.all([solve(page), solve(other)]);
  for (const window of [page, other]) {
    await window.getByRole('link', { name: 'Freibauer' }).click();
    await shows(window, { today: 2, total: 2 });
  }
});

test('whoever returns to a window finds what was solved in the other one', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await shows(page, { today: 0, total: 0 });
  await solve(await context.newPage());
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await shows(page, { today: 1, total: 1 });
});

test('on a page that stays open, a new day begins by itself', async ({ page }) => {
  await solve(page);
  await page.goto('./');
  await shows(page, { today: 1, total: 1 });
  await page.clock.fastForward('24:00:00');
  await shows(page, { today: 0, total: 1 });
});

test('a file that cannot be read in changes nothing and says why', async ({ page }) => {
  await page.goto('./#progress');
  const status = page.getByRole('status');
  for (const [content, english, german] of [
    [
      '{"app": "freibauer", "version": 1, "results": [',
      'The file is damaged',
      'Die Datei ist beschädigt',
    ],
    [
      '{"app": "freibauer", "version": 2}',
      'This file needs a newer version',
      'Diese Datei braucht eine neuere Version',
    ],
  ] as const) {
    await readIn(page, content);
    await expect(status).toContainText(english);
    await shows(page, { today: 0, total: 0 });
    await page.getByRole('button', { name: 'Deutsch' }).click();
    await expect(status).toContainText(german);
    await page.getByRole('button', { name: 'English' }).click();
  }
});

test('whoever picks no file after all can go on', async ({ page }) => {
  await page.goto('./#progress');
  const dialog = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Read in a file' }).click();
  await dialog;
  // Playwright cannot close the dialog, so this says what the browser would say.
  const input = page.locator('input[type=file]');
  await input.dispatchEvent('cancel');
  await expect(input).toHaveCount(0);
  await expect(page.getByRole('status')).toBeEmpty();
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    test.use({ viewport });

    test('where nothing can be kept, the player sees it beside the result', async ({ page }) => {
      await page.addInitScript(blockStorage);
      const board = await openPuzzle(page, 'fork', 'twoMates');
      await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
      const places = async () => [
        await page.locator('cg-board').boundingBox(),
        await page.getByRole('button', { name: /Flip board|Brett drehen/ }).boundingBox(),
      ];
      const before = await places();
      await board.drag('f4', 'h5');

      const warning = page.getByRole('alert');
      for (const [text, otherLanguage] of [
        ['Not saved', 'Deutsch'],
        ['Nicht gespeichert', 'English'],
      ] as const) {
        await expect(warning).toHaveText(text);
        await expect(warning).toBeInViewport({ ratio: 1 });
        // Nothing has moved, and nobody had to scroll.
        expect(await places()).toEqual(before);
        await page.getByRole('button', { name: otherLanguage }).click();
      }

      await page.getByRole('button', { name: 'Next puzzle' }).click();
      await expect(page.getByRole('status')).toHaveText('Find the best move for White');
      await expect(warning).toBeHidden();
    });
  });
}

test('where nothing can be kept, the player can still solve puzzles', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.addInitScript(blockStorage);
  await solve(page);
  await page.goto('./#progress');
  await shows(page, { today: '–', total: '–' });
  await page.getByRole('button', { name: 'Save as a file' }).click();
  await expect(page.getByRole('status')).toContainText('That did not work');
  expect(errors).toEqual([]);
});

test('numbers that can no longer be read are not shown any more', async ({ page }) => {
  await solve(page);
  await page.goto('./');
  await shows(page, { today: 1, total: 1 });
  await page.evaluate(blockStorage);
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await shows(page, { today: '–', total: '–' });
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

/** Runs in the page: from now on, the browser refuses to keep or to read anything. */
function blockStorage(): void {
  IDBFactory.prototype.open = () => {
    throw new DOMException('The storage is blocked', 'SecurityError');
  };
}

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
