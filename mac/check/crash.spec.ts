import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import texts from '../../src/i18n/en/placement';
import type {} from '../../src/progress/mac-shell';
import type { Progress } from '../../src/progress/progress';
import { expect, test, type App, type Mac } from './app';

/** What pages/progress.ts offers. */
declare const progress: Progress;
declare const record: (time: number, puzzle?: string) => Promise<void>;

test('a crash while results are written harms none that was kept', async ({ mac }) => {
  const kept: number[] = [];
  let file = '';
  for (let crash = 1; crash <= 4; crash++) {
    const app = await openProgress(mac);
    expect(await times(app)).toEqual(expect.arrayContaining(kept));
    void app
      .evaluate(async (crash) => {
        const { check } = window.webkit.messageHandlers as unknown as {
          check: { postMessage(message: object): void };
        };
        for (let time = crash * 10_000; ; time++) {
          await record(time);
          if (!progress.notKept) check.postMessage({ kept: time });
        }
      }, crash)
      .catch(() => {});
    await expect.poll(() => app.kept.length, { intervals: [5] }).toBeGreaterThan(5 * crash);
    await app.crash();
    kept.push(...app.kept);

    const now = readFileSync(join(mac.dataFolder, 'progress.jsonl'), 'latin1');
    expect(now.startsWith(file)).toBe(true);
    file = now;
  }
  console.log(`    ${kept.length} results kept, 4 crashes`);
  expect(await times(await openProgress(mac))).toEqual(expect.arrayContaining(kept));
});

// If the file were written anew for every result instead of only growing, nothing else would
// notice: the crashes above hardly ever meet the short moment in which that does harm.
test('a result that only partly fits on the disk harms no other', async ({ mac }) => {
  const file = join(mac.dataFolder, 'progress.jsonl');
  const before = await openProgress(mac, 1);
  await before.evaluate(() => record(1));
  await before.evaluate(() => record(2));
  expect(await before.evaluate(() => progress.notKept)).toBe(false);
  const complete = readFileSync(file, 'latin1');

  await before.evaluate((long) => record(3, long), 'x'.repeat(2_000));
  expect(await before.evaluate(() => progress.notKept)).toBe(true);
  const torn = readFileSync(file, 'latin1');
  expect(torn).toHaveLength(complete.length + 1024);
  expect(torn.startsWith(complete)).toBe(true);
  expect(await times(before)).toEqual([1, 2]);
  await before.crash();

  const after = await openProgress(mac);
  expect(await times(after)).toEqual([1, 2]);
  await after.evaluate(() => record(4));
  expect(await times(after)).toEqual([1, 2, 4]);
  await after.quit();
  expect(await times(await openProgress(mac))).toEqual([1, 2, 4]);
});

test('the app does not quit without a question while something is not written', async ({ mac }) => {
  const file = join(mac.dataFolder, 'progress.jsonl');
  const before = await openProgress(mac);
  await before.evaluate(() => record(1));
  chmodSync(file, 0o400);
  await before.evaluate(() => record(2));
  await before.tryToQuit();
  await expect.poll(() => before.dialogs).toEqual(['Not everything is saved']);
  // The player has said no, and does something about it.
  expect(await before.evaluate(() => progress.notKept)).toBe(true);
  chmodSync(file, 0o600);
  await before.quit();
  expect(before.dialogs).toHaveLength(1);

  const after = await openProgress(mac);
  expect(await times(after)).toEqual([1, 2]);
  chmodSync(file, 0o400);
  await after.evaluate(() => record(3));
  await after.quitAnyway();
  expect(after.dialogs).toEqual(['Not everything is saved']);
});

test('if the page crashes, it comes back and nothing is missing', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.click('Solve a puzzle');
  await app.solvePuzzle();
  await app.click('Freibauer');
  await app.shows('Solved today: 1');
  await app.evaluate(() => void Object.assign(globalThis, { old: true }));
  await app.crashPage();
  expect(await app.evaluate(() => 'old' in globalThis)).toBe(false);
  await app.shows('Solved today: 1');
});

test('if the page crashes before it is there, the window still comes', async ({ mac }) => {
  const app = await mac.start({ crashAtOnce: true });
  await app.shows(texts.question);
});

async function openProgress(mac: Mac, limit?: number): Promise<App> {
  const app = await mac.start({ limit });
  await app.open('check/progress.html');
  return app;
}

const times = (app: App) =>
  app.evaluate(async () => (await progress.results()).map(({ time }) => time));
