import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { preview } from 'vite';
import type { Request } from '../../src/progress/mac-shell';
import { checks } from '../../src/progress/storage.checks';
import { solveOwnPuzzle } from '../../e2e/support/own-puzzles';
import { readIn, save } from '../../e2e/support/progress';
import { expect, shipped, test } from './app';

test('what was solved is still there after a restart', async ({ mac }) => {
  const before = await mac.start();
  await before.toProfile();
  await before.shows('Solved today: 0');
  await before.click('Freibauer');
  await before.click('Solve a puzzle');
  await before.solvePuzzle();
  await before.quit();

  const after = await mac.start();
  await after.toProfile();
  await after.shows('Solved today: 1');
  await after.shows('In total: 1');
});

test('if the app is open twice, both count together', async ({ mac }) => {
  const [first, second] = [await mac.openStartPage(), await mac.openStartPage()];
  for (const app of [first, second]) {
    await app.click('Solve a puzzle');
    await app.solvePuzzle();
    await app.toProfile();
  }
  await second.shows('In total: 2');
  await first.click('In total: ');
  await first.shows('In total: 2');
});

test('the file does what every storage has to do', async ({ mac }) => {
  const app = await mac.start();
  await app.open('check/storage.html');
  const outcomes = await app.evaluate(async () => {
    while (!('outcomes' in window)) await new Promise((resolve) => setTimeout(resolve, 10));
    return window.outcomes;
  });
  const names = Object.keys(checks);
  expect(outcomes).toEqual(Object.fromEntries(names.map((name) => [name, 'passed'])));
  console.log(`    ${names.length} checks passed`);
});

test('a file moves progress from the browser to the Mac app and back', async ({ mac, page }) => {
  // The files of the app are those of the website.
  const website = await preview({
    build: { outDir: join(shipped, 'Contents/Resources/web') },
    preview: { host: '127.0.0.1', port: 0 },
  });
  await page.goto(`${website.resolvedUrls!.local[0]!}#start`);
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await page.getByRole('link', { name: 'In total: 2' }).click();
  const file = join(mac.home, 'from the browser.json');
  writeFileSync(file, (await save(page)).content);

  const app = await mac.start();
  await app.toProfile();
  await app.click('In total: 0');
  await app.shows('Your progress is kept in a file on this Mac.');
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows('New results: 2');
  await app.shows('In total: 2');
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows('Nothing new in this file');
  await app.shows('In total: 2');

  await app.click('Freibauer');
  await app.click('Solve a puzzle');
  await app.solvePuzzle();
  await app.toProfile();
  await app.click('In total: 3');
  const back = join(mac.home, 'from the Mac.json');
  await app.pickNext(back);
  await app.click('Save as a file');
  await expect.poll(() => existsSync(back)).toBe(true);
  const name = expect.stringMatching(/^save as freibauer-\d{4}-\d\d-\d\d\.json$/);
  await expect.poll(() => app.dialogs).toEqual(['open', 'open', name]);

  await readIn(page, readFileSync(back, 'utf8'));
  await expect(page.getByRole('status')).toHaveText('New results: 1');
  await expect(page.getByText('In total: 3')).toBeVisible();
  await website.close();
});

test('whoever closes a dialog again changes nothing', async ({ mac }) => {
  const app = await mac.start();
  await app.toProfile();
  await app.click('In total: 0');
  await app.click('Save as a file');
  await app.click('Read in a file');
  await expect.poll(() => app.dialogs).toEqual([expect.stringContaining('save as'), 'open']);
  await app.shows('In total: 0');
  const status = () => document.querySelector('[role=status]')!.textContent;
  expect(await app.evaluate(status)).toBe('');
});

for (const end of ['quit', 'close'] as const) {
  test(`what is not written yet is there after the player says “${end}”`, async ({ mac }) => {
    const before = await mac.openStartPage();
    await before.click('Solve a puzzle');
    await before.evaluate(() => {
      // The disk is so slow that nothing is written until then.
      const { freibauer } = window.webkit.messageHandlers;
      const post = freibauer.postMessage.bind(freibauer);
      const beforeQuit = window.beforeQuit!;
      const end = new Promise<void>((begin) => {
        window.beforeQuit = () => {
          begin();
          return beforeQuit();
        };
      });
      freibauer.postMessage = (request: Request) => end.then(() => post(request));
    });
    await before.solvePuzzle();
    await before.quit(end);
    const after = await mac.start();
    await after.toProfile();
    await after.shows('In total: 1');
  });
}

for (const way of ['quit', '⌘Q', 'close'] as const) {
  test(`a page that hangs does not keep the player from quitting with “${way}”`, async ({
    mac,
  }) => {
    const app = await mac.start();
    void app.evaluate(() => {
      for (;;);
    });
    const asked = Date.now();
    await app.quit(way);
    expect(Date.now() - asked).toBeLessThan(5_000);
  });
}
