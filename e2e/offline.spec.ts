import { execFileSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';
import { solveOwnPuzzle } from './support/own-puzzles';
import { test, type Website } from './support/website';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const ready = (page: Page) => page.getByText('Ready offline');

/** A file that the start page does without. So only the service worker asks for it. */
const puzzles = (website: Website) => website.files.find((path) => path.includes('lichess'))!;

/** The commit of the app that is online first. The next one is called "next". */
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

/** What the page for the sources says about its version. */
const version = (page: Page) => page.getByRole('definition').filter({ hasText: 'GPL' }).last();

/**
 * Which of these files the page gets. For ten minutes the browser may still have them from loading
 * them, whatever is saved for good. That does not count.
 */
const gets = (page: Page, files: string[]) =>
  page.evaluate(async (files) => {
    const get = (path: string) => fetch(path, { cache: 'no-store' }).catch(() => undefined);
    const answers = await Promise.all(files.map(get));
    return files.filter((_, i) => answers[i]?.ok);
  }, files);

/** Runs in the page: from now on, it shows when a new version has taken over. */
function showNewVersion(): void {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    document.documentElement.id = 'new-version';
  });
}

const newVersion = (page: Page) => page.locator('#new-version');

/** Loads the page anew without its service worker, as browsers do when Shift is held down. */
async function hardReload(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const loaded = page.waitForEvent('load');
  await session.send('Page.reload', { ignoreCache: true });
  await loaded;
}

test('once it says so, the app works without the internet', async ({ page, website }) => {
  website.cacheControl = 'no-store';
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  await website.stop();

  await page.reload();
  await expect(ready(page)).toBeVisible();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  const solved = page.getByText('Solved today: 1');
  await expect(solved).toBeVisible();
  await page.reload();
  await expect(solved).toBeVisible();
});

test('it says so once every file is here, and not before', async ({ page, website }) => {
  const last = puzzles(website);
  const arrival = Promise.withResolvers<void>();
  website.delays.set(last, arrival.promise);
  await page.goto('./');
  await expect.poll(() => [...website.asked]).toEqual(expect.arrayContaining(website.files));
  // The others take no time to arrive.
  await page.waitForTimeout(500);
  await expect(ready(page)).toBeHidden();
  arrival.resolve();
  await expect(ready(page)).toBeVisible();

  await website.stop();
  expect(await gets(page, website.files)).toEqual(website.files);
});

test('it does not say so if a file is missing, and gets it on the next visit', async ({
  page,
  website,
}) => {
  const missing = puzzles(website);
  const refusal = Promise.reject(new Error('Not found'));
  refusal.catch(() => {});
  website.delays.set(missing, refusal);
  await page.goto('./');
  await expect.poll(() => website.asked.has(missing)).toBe(true);
  // The browser gives up. Nothing more is to come.
  await expect
    .poll(() => page.evaluate(async () => !(await navigator.serviceWorker.getRegistration())))
    .toBe(true);
  await expect(ready(page)).toBeHidden();

  website.delays.clear();
  await page.reload();
  await expect(ready(page)).toBeVisible();
});

test('what the browser has cleared away is fetched again before it says so', async ({
  page,
  website,
}) => {
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  const gone = puzzles(website);
  await page.evaluate(async (gone) => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (request.url.includes(gone)) await cache.delete(request);
      }
    }
  }, gone);

  const arrival = Promise.withResolvers<void>();
  website.delays.set(gone, arrival.promise);
  website.asked.clear();
  await page.reload();
  await expect.poll(() => website.asked.has(gone)).toBe(true);
  await expect(ready(page)).toBeHidden();
  arrival.resolve();
  await expect(ready(page)).toBeVisible();
  await website.stop();
  expect(await gets(page, website.files)).toEqual(website.files);
});

test('if the browser cannot get at what it has saved, the website still comes from the server', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright gets into service workers only there');
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  const [worker] = page.context().serviceWorkers();
  await worker!.evaluate(() => {
    const broken = () => Promise.reject(new Error('Broken'));
    Object.assign(caches, { open: broken, keys: broken, match: broken });
  });
  await page.reload();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByText('Solved today: 1')).toBeVisible();
  await expect(ready(page)).toBeHidden();
});

test('it is also true for a page that has been loaded without the service worker', async ({
  page,
  browserName,
  website,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright can do that only there');
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  await hardReload(page);
  await expect(ready(page)).toBeVisible();
  await website.stop();
  expect(await gets(page, website.files)).toEqual(website.files);
});

test('a page keeps its files if another one has been loaded without the service worker', async ({
  page,
  browserName,
  website,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright can do that only there');
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  await page.evaluate(showNewVersion);
  const files = website.files;
  website.publish('dist-e2e-next');
  const visit = await page.context().newPage();
  await visit.goto('./');
  await expect(newVersion(page)).toBeAttached();
  await hardReload(visit);
  await expect(ready(visit)).toBeVisible();
  expect(await gets(page, files)).toEqual(files);
});

test('a new version comes with the next visit and leaves a puzzle alone that has begun', async ({
  page,
  website,
}) => {
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await expect(page.getByRole('status')).toHaveText(/^Find the best move/);

  await page.evaluate(showNewVersion);
  const files = website.files;
  website.publish('dist-e2e-next');
  // Whoever comes first makes the browser look for it.
  const visit = await page.context().newPage();
  await visit.goto('./#sources');
  await expect(version(visit)).toContainText(commit.slice(0, 7));
  await expect(newVersion(page)).toBeAttached();
  await visit.reload();
  await expect(version(visit)).toContainText('next');
  // By now it could have cleared away what the first page still needs.
  await visit.getByRole('link', { name: 'Freibauer' }).click();
  await expect(ready(visit)).toBeVisible();
  expect(await gets(page, files)).toEqual(files);
  await solveOwnPuzzle(page);
  await page.reload();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByText('Solved today: 1')).toBeVisible();
  await page.getByRole('link', { name: 'Sources' }).click();
  await expect(version(page)).toContainText('next');
});

test('a page that starts while a new version arrives keeps its files as well', async ({
  page,
  website,
}) => {
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  await page.addInitScript(showNewVersion);
  // From the next visit on, it takes a while until the page turns to its service worker.
  await page.addInitScript(() => {
    const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = async (...all) => {
      await new Promise((done) => addEventListener('go-on', done));
      return register(...all);
    };
  });
  const files = website.files;
  website.publish('dist-e2e-next');
  await page.reload();
  await expect(newVersion(page)).toBeAttached();
  await page.evaluate(() => dispatchEvent(new Event('go-on')));
  // What it says to the service worker is over in no time.
  await page.waitForTimeout(500);
  expect(await gets(page, files)).toEqual(files);
});

test('the files of older versions go once nobody needs them, and nothing else', async ({
  page,
  website,
}) => {
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  // All websites of an account share this storage. What it says is no business of the app.
  await page.evaluate(async () => {
    const theirs = await caches.open('another website');
    await theirs.put('theirs.txt', new Response('Theirs'));
  });
  expect(await gets(page, ['theirs.txt'])).toEqual([]);
  const kept = () => page.evaluate(() => caches.keys());
  expect(await kept()).toHaveLength(2);

  await page.addInitScript(showNewVersion);
  website.publish('dist-e2e-next');
  await page.reload();
  await expect(newVersion(page)).toBeAttached();
  expect(await kept()).toHaveLength(3);
  await page.reload();
  await expect.poll(kept).toEqual(['another website', 'freibauer next']);
});

test('version.json names the commit that is online, whatever the browser has saved', async ({
  page,
  website,
}) => {
  const online = () =>
    page.evaluate(async () => (await fetch('version.json', { cache: 'no-store' })).json());
  await page.goto('./');
  await expect(ready(page)).toBeVisible();
  expect(await online()).toEqual({ commit });
  website.publish('dist-e2e-next');
  expect(await online()).toEqual({ commit: 'next' });
  await website.stop();
  await expect(online()).rejects.toThrow();
});

test('it also works after the browser was closed', async ({
  playwright,
  browserName,
  website,
}, testInfo) => {
  website.cacheControl = 'no-store';
  const open = async () => {
    const profile = testInfo.outputPath('profile');
    const context = await playwright[browserName].launchPersistentContext(profile);
    const [page = await context.newPage()] = context.pages();
    await page.goto(website.address);
    await expect(ready(page)).toBeVisible();
    return context;
  };
  await (await open()).close();
  await website.stop();
  await (await open()).close();
});
