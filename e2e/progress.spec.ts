import { expect, test, type Page } from '@playwright/test';
import type { Result } from '../src/progress/result';
import { firstFile } from '../src/progress/storage.checks';
import type { ScreenBoard } from './support/board';
import { blockStorage, databases, forget, openDialog, readIn, save } from './support/progress';
import { openPuzzle } from './support/puzzle';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

test('what was solved is still there after a restart, and can be saved and read in', async ({
  page,
}) => {
  await solve(page);
  await toProfile(page);
  await shows(page, { today: 1, total: 1 });
  await page.reload();
  await shows(page, { today: 1, total: 1 });

  await page.getByRole('link', { name: 'Solved today' }).click();
  await expect(page.getByText('Your results and games are kept only here.')).toBeVisible();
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
  // Unlike the clock of these tests, a real one also counts parts of a millisecond.
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    performance.now = () => now() + Math.random();
  });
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
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60_000));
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
      wrongMove: { ply: 3, move: 'e2d4' },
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
    await toProfile(window);
    await shows(window, { today: 2, total: 2 });
  }
});

test('whoever returns to a window finds what was solved in the other one', async ({
  page,
  context,
}) => {
  await page.goto('./#profile');
  await shows(page, { today: 0, total: 0 });
  await solve(await context.newPage());
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await shows(page, { today: 1, total: 1 });
});

test('on a page that stays open, a new day begins by itself', async ({ page }) => {
  await solve(page);
  await page.goto('./#profile');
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
      '{"app": "freibauer", "version": 3}',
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

test('whoever picks no file after all can still pick one later', async ({ page }) => {
  await page.goto('./#progress');
  await openDialog(page);
  // Playwright cannot close the dialog, so this says what the browser would say.
  const input = page.locator('input[type=file]');
  await input.dispatchEvent('cancel');
  await expect(input).toHaveCount(0);
  await expect(page.getByRole('status')).toBeEmpty();
  await readIn(page, firstFile);
  await expect(page.getByRole('status')).toHaveText('New results: 5');
});

test('a file is read in even if the player has left the page meanwhile', async ({ page }) => {
  const errors = uncaughtErrors(page);
  await page.goto('./#progress');
  const pick = await openDialog(page);
  await toProfile(page);
  await shows(page, { today: 0, total: 0 });
  await pick(firstFile);
  await expect(async () => {
    // A dialog that closes gives the window its focus back.
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await expect(page.getByText('In total: 4')).toBeVisible({ timeout: 100 });
  }).toPass();
  expect(errors).toEqual([]);
});

test('where nothing can be kept, the player can still solve puzzles', async ({ page }) => {
  const errors = uncaughtErrors(page);
  await page.addInitScript(blockStorage);
  await solve(page);
  await page.goto('./#progress');
  await shows(page, { today: '–', total: '–' });
  await page.getByRole('button', { name: 'Save as a file' }).click();
  await expect(page.getByRole('status')).toContainText('That did not work');
  expect(errors).toEqual([]);
});

test('what could not be kept is kept with the next result, and the warning stays until then', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'twoMates');
  const open = await page.evaluateHandle(() => IDBFactory.prototype.open);
  await page.evaluate(blockStorage);
  await solveOn(page, board);
  const warning = page.getByRole('alert');
  await expect(warning).toHaveText('Not saved');

  // A look at the profile does not change that.
  await toProfile(page);
  await shows(page, { today: '–', total: '–' });
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await expect(warning).toHaveText('Not saved');

  await page.evaluate((open) => void (IDBFactory.prototype.open = open), open);
  await solveOn(page, board);
  await expect(warning).toBeHidden();
  await toProfile(page);
  await shows(page, { today: 2, total: 2 });
});

test('whoever has left before a result turns out not to be kept sees it on coming back', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'twoMates');
  await page.evaluate(() => {
    // It takes a minute until the browser refuses.
    IDBFactory.prototype.open = () => {
      const request = { error: new DOMException('Out of order') } as IDBOpenDBRequest;
      setTimeout(() => request.onerror?.(new Event('error')), 60_000);
      return request;
    };
  });
  await solveOn(page, board);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  const warning = page.getByRole('alert');
  await expect(warning).toBeHidden();
  await expect(async () => {
    await page.clock.fastForward('01:00');
    await expect(warning).toHaveText('Not saved', { timeout: 100 });
  }).toPass();

  // Once it is known, nobody has to wait for the next refusal to see it.
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await expect(warning).toHaveText('Not saved');
});

test('numbers that can no longer be read are not shown any more', async ({ page }) => {
  await solve(page);
  await page.goto('./#profile');
  await shows(page, { today: 1, total: 1 });
  await page.evaluate(blockStorage);
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await shows(page, { today: '–', total: '–' });
});

test('the chosen language stays on the device: no file has it, and none changes it', async ({
  page,
}) => {
  await solve(page);
  await page.goto('./#progress');
  const { content } = await save(page);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  expect((await save(page)).content).toBe(content);

  await forget(page);
  await page.reload();
  await readIn(page, content);
  await expect(page.getByRole('status')).toHaveText('Neue Ergebnisse: 1');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Datei einlesen' })).toBeVisible();
});

test('what other websites keep under the same address stays as it is', async ({ page }) => {
  await page.goto('./#sources');
  // Whoever has chosen a language wants it to stay, even if the browser has asked for the same.
  for (const name of ['Deutsch', 'English']) await page.getByRole('button', { name }).click();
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
  await page.goto('./#games');
  await expect(page.getByText('You have not played a game yet')).toBeVisible();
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
  expect(kept).toEqual({
    other: 'theirs',
    'freibauer.asked': expect.any(String),
    'freibauer.language': 'en',
    'freibauer.saving': expect.any(String),
    theirs: ['theirs'],
    databases: [...databases, 'other'],
  });
});

/** Opens a puzzle and solves it. */
async function solve(page: Page): Promise<void> {
  await solveOn(page, await openPuzzle(page, 'twoMates'));
}

/** Solves the puzzle "twoMates", which is on the board already. */
async function solveOn(page: Page, board: ScreenBoard): Promise<void> {
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  await board.drag('e3', 'c5');
  await expect(page.getByRole('status')).toHaveText('Solved');
}

/** The errors on this page that nobody has caught. More may come. */
function uncaughtErrors(page: Page): Error[] {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  return errors;
}

/** Goes from any other page to the profile, as the player does. The numbers are there. */
async function toProfile(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
}

/** Checks the numbers on the page. */
async function shows(page: Page, numbers: { today: number | '–'; total: number | '–' }) {
  await expect(page.getByText(`Solved today: ${numbers.today}`)).toBeVisible();
  await expect(page.getByText(`In total: ${numbers.total}`)).toBeVisible();
}
