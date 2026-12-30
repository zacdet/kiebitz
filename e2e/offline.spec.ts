import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type BrowserType, type Page } from '@playwright/test';
import { demos } from '../content/demos';
import en from '../src/i18n/en/practice';
import { exercises } from '../src/practice/exercises';
import { reasonOf } from '../src/why/cases.test-support';
import { cases, showsWhatFollows } from './support/cases';
import { skipDemo } from './support/demo';
import { engineFiles } from './support/engine';
import { missedAgain, missedAt, openHome, suggests } from './support/home';
import { solveOwnPuzzle } from './support/own-puzzles';
import { threeGames } from './support/openings';
import { inOrder, packs, replacePacks } from './support/packs';
import { countResults, fillStorage, keep } from './support/progress';
import { builtFrom, test, type Website } from './support/website';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const ready = (page: Page) => page.getByText('Ready offline');

/** What the page says about a puzzle once it is the player's turn. */
const begun = /^Find the best move for (White|Black)$/;

/** The start page does without such files. So only the service worker asks for them. */
const isPuzzles = (path: string) => packs.test(path);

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

/** Whether the browser is still at work on a version. */
const isInstalling = (page: Page) =>
  page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.installing);

/** What the browser has saved, by the names of the versions. */
const kept = (page: Page) => page.evaluate(() => caches.keys());

/** As a delay, it makes the website say that there is no such file. */
function notFound(): Promise<void> {
  const refusal = Promise.reject(new Error('Not found'));
  // Nobody may ask for the file.
  refusal.catch(() => {});
  return refusal;
}

/** Makes this file disappear from everything the browser has saved. */
const clearAway = (page: Page, gone: string) =>
  page.evaluate(async (gone) => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (request.url.includes(gone)) await cache.delete(request);
      }
    }
  }, gone);

/** Opens the website in a browser that keeps everything in this folder, even when it is closed. */
async function openFrom(profile: string, browser: BrowserType, website: Website): Promise<Page> {
  const viewport = { width: 360, height: 640 };
  const context = await browser.launchPersistentContext(profile, { viewport });
  const [page = await context.newPage()] = context.pages();
  await page.goto(`${website.address}#start`);
  await expect(ready(page)).toBeVisible();
  return page;
}

/** Loads the page anew without its service worker, as browsers do when Shift is held down. */
async function hardReload(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const loaded = page.waitForEvent('load');
  await session.send('Page.reload', { ignoreCache: true });
  await loaded;
}

test('once it says so, the app works without the internet', async ({ page, website }) => {
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await website.stop();

  await page.reload();
  await expect(ready(page)).toBeVisible();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  const solved = page.getByText('Solved today: 1');
  await expect(solved).toBeVisible();
  await page.reload();
  await expect(solved).toBeVisible();

  // Neither the analysis board nor the engine has been needed before.
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Analyse' }).click();
  await expect(page.getByRole('status')).toHaveText(/^Equal/);

  // Nor has the game.
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Black' }).click();
  await page.getByRole('button', { name: 'Play normally' }).click();
  await expect(page.getByRole('status')).toHaveText('It is your turn');
});

test('without the internet, a new player still gets the question and the test', async ({
  page,
  website,
}) => {
  website.cacheControl = 'no-store';
  await page.goto('./');
  // Only the start page says whether everything is there.
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(ready(page)).toBeVisible();
  await website.stop();

  await page.goto('./');
  await page.getByRole('button', { name: 'I know the rules' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  const isAtSecond = async () => {
    await expect(page.getByRole('banner')).toContainText('2 of 20');
    await expect(page.getByRole('status')).toHaveText(begun);
  };
  await isAtSecond();
  // As if the app was opened again on another day.
  await page.goto('./');
  await isAtSecond();
});

test('without the internet, every exercise and every other way to get puzzles still works', async ({
  page,
  website,
}) => {
  // It opens a page for every exercise, one after the other.
  test.slow();
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await website.stop();
  await page.reload();

  const status = page.getByRole('status');
  for (const address of ['#mixed', '#puzzle']) {
    await page.goto(`./${address}`);
    await expect(status).toHaveText(begun);
    await page.getByRole('link', { name: 'Freibauer' }).click();
    await expect(page.getByRole('link', { name: 'Solve a puzzle' })).toBeVisible();
  }
  for (const { area, key } of exercises) {
    await page.goto(`./#practice/${key}`);
    await expect(page.getByText(`${en[area]}: ${en[key]}`)).toBeVisible();
    // First comes the demo, and then a puzzle.
    const [first, second] = demos[key].steps.map(({ text }) => text.en);
    await expect(status).toHaveText(first!);
    await page.getByRole('button', { name: 'Forward' }).click();
    await expect(status).toHaveText(second!);
    await skipDemo(page);
    await expect(status).toHaveText(begun);
  }
});

for (const internet of ['with', 'without']) {
  test(`from the second visit on, the engine comes from what was saved, ${internet} the internet`, async ({
    page,
    website,
  }) => {
    test.setTimeout(90_000);
    website.cacheControl = 'no-store';
    const costly = cases.find((one) => one.cost === 'material' && !reasonOf(one))!;
    const missed = cases.find((one) => one.cost === 'missed' && reasonOf(one))!;
    await replacePacks(page, inOrder([costly.puzzle, missed.puzzle]));
    await page.goto('./#start');
    await expect(ready(page)).toBeVisible();
    if (internet === 'without') await website.stop();
    website.asked.clear();
    await page.clock.install();
    await page.reload();
    await page.getByRole('link', { name: 'Solve a puzzle' }).click();
    await showsWhatFollows(page, costly);
    await page.clock.resume();
    await page.getByRole('button', { name: 'Next puzzle' }).click();
    await showsWhatFollows(page, missed);
    expect([...website.asked].filter((path) => engineFiles.test(`/${path}`))).toEqual([]);
  });
}

test('without the internet, mistakes that are due are still what is next', async ({
  page,
  website,
}) => {
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await website.stop();
  await openHome(page, missedAt(Date.now() - 4 * 24 * 60 * 60 * 1000));
  await (await suggests(page, ...missedAgain)).click();
  await expect(page.getByRole('banner')).toContainText('1 of 6');
  await expect(page.getByRole('status')).toHaveText(begun);
});

test('without the internet, the openings of the player still have their names', async ({
  page,
  website,
}) => {
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await website.stop();
  await keep(page, [], threeGames);
  await page.reload();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await page.getByRole('link', { name: "Bishop's Opening" }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText("Bishop's Opening");
  await page.getByRole('link', { name: 'Won' }).click();
  await expect(page.getByRole('heading', { name: 'Moves' }).locator('+ p')).toHaveText(
    "Bishop's Opening",
  );
});

test('whoever starts at once gets a puzzle, however long it takes to save the app', async ({
  page,
  website,
}) => {
  const never = new Promise<void>(() => {});
  website.files.filter(isPuzzles).forEach((file) => website.halves.set(file, never));
  // Otherwise, Chromium would use the first download of a file for the page as well.
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect.poll(() => [...website.asked].some(isPuzzles)).toBe(true);
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
});

test('a page gets the whole of a file that is just being saved', async ({ page, website }) => {
  const file = website.files.find(isPuzzles)!;
  const rest = Promise.withResolvers<void>();
  website.halves.set(file, rest.promise);
  await page.goto('./#start');
  await expect.poll(() => website.asked.has(file)).toBe(true);
  const answer = page.evaluate(async (file) => (await fetch(file)).text(), file);
  await page.waitForTimeout(500);
  rest.resolve();
  expect(await answer).toBe(await (await page.request.get(file)).text());
});

test('it says so once every file is here, and not before', async ({ page, website }) => {
  const last = website.files.find(isPuzzles)!;
  const arrival = Promise.withResolvers<void>();
  website.delays.set(last, arrival.promise);
  await page.goto('./#start');
  await expect.poll(() => [...website.asked]).toEqual(expect.arrayContaining(website.files));
  // The others take no time to arrive.
  await page.waitForTimeout(500);
  await expect(ready(page)).toBeHidden();
  arrival.resolve();
  await expect(ready(page)).toBeVisible();

  await website.stop();
  expect(await gets(page, website.files)).toEqual(website.files);
});

/** What may go wrong on the first visit. Each returns what puts it right again. */
const mishaps: Record<string, (website: Website, page: Page) => Promise<() => unknown>> = {
  'a file is missing': async ({ files, delays }) => {
    delays.set(files.find(isPuzzles)!, notFound());
    return () => delays.clear();
  },
  'there is something else in a file': async ({ files, contents }) => {
    contents.set(files.find(isPuzzles)!, '{"puzzles":[]}');
    return () => contents.clear();
  },
  'there is not enough room': async ({ address }, page) => {
    const session = await page.context().newCDPSession(page);
    const { origin } = new URL(address);
    await session.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 300_000 });
    return () => session.send('Storage.overrideQuotaForOrigin', { origin });
  },
};

for (const [mishap, happen] of Object.entries(mishaps)) {
  test(`if ${mishap}, it does not say so, and the next visit starts afresh`, async ({
    page,
    browserName,
    website,
  }) => {
    test.skip(
      mishap === 'there is not enough room' && browserName !== 'chromium',
      'Playwright can do that only there',
    );
    const putRight = await happen(website, page);
    await page.goto('./#start');
    await expect.poll(() => [...website.asked].some(isPuzzles)).toBe(true);
    // The browser gives up. Nothing more is to come.
    await expect
      .poll(() => page.evaluate(async () => !(await navigator.serviceWorker.getRegistration())))
      .toBe(true);
    await expect(ready(page)).toBeHidden();
    expect(await kept(page)).toEqual([]);

    await putRight();
    await page.reload();
    await expect(ready(page)).toBeVisible();
    await website.stop();
    expect(await gets(page, website.files)).toEqual(website.files);
  });
}

test('a new version waits until the server has all of it', async ({ page, website }) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  // For some minutes after a deployment, GitHub Pages may still send an old file.
  website.contents.set('index.html', await (await page.request.get('./')).text());
  website.publish('dist-e2e-next');
  const files = website.files;
  for (let visit = 0; visit < 2; visit++) {
    website.asked.clear();
    await page.reload();
    await expect.poll(() => website.asked.has('index.html')).toBe(true);
    await expect.poll(() => isInstalling(page)).toBe(false);
    await expect(ready(page)).toBeVisible();
    expect(await kept(page)).toEqual([`freibauer ${builtFrom()}`]);
  }

  website.contents.clear();
  await page.addInitScript(showNewVersion);
  await page.reload();
  await expect(newVersion(page)).toBeAttached();
  await page.goto('./#sources');
  await page.reload();
  await expect(version(page)).toContainText('next');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(ready(page)).toBeVisible();
  await website.stop();
  expect(await gets(page, files)).toEqual(files);
});

test('it goes on saying so while a new version takes its time', async ({ page, website }) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  const { files } = website;
  website.publish('dist-e2e-next');
  const last = website.files.find((path) => !files.includes(path))!;
  website.delays.set(last, new Promise(() => {}));
  await page.reload();
  await expect.poll(() => website.asked.has(last)).toBe(true);
  await page.reload();
  await expect(ready(page)).toBeVisible();
});

test('what the browser has cleared away is fetched again before it says so', async ({
  page,
  website,
}) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  const gone = website.files.find(isPuzzles)!;
  await clearAway(page, gone);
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

test('it does not say so while only the service worker of an older version is there', async ({
  page,
  website,
}) => {
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  // With nothing saved any more, the page comes from the server, and that has a new version by now.
  await clearAway(page, '');
  website.publish('dist-e2e-next');
  website.delays.set(website.files.find(isPuzzles)!, notFound());
  website.asked.clear();
  await page.reload();
  await expect.poll(() => [...website.asked].some(isPuzzles)).toBe(true);
  // The browser gives up. Nothing more is to come.
  await expect.poll(() => isInstalling(page)).toBe(false);
  // The older service worker answers in no time.
  await page.waitForTimeout(500);
  await expect(ready(page)).toBeHidden();
  await page.goto('./#sources');
  await expect(version(page)).toContainText('next');
});

test('it is still true after some time on other websites', async ({
  page,
  browserName,
  website,
}) => {
  test.skip(browserName !== 'webkit', 'This is about a mistake of WebKit');
  test.slow();
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  // After ten seconds, WebKit stops the service worker. From then on, it cannot read any more what
  // was saved in a private window, and that is what the tests run in.
  await page.goto('about:blank');
  await page.waitForTimeout(12_000);
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await website.stop();
  expect(await gets(page, website.files)).toEqual(website.files);
});

test('it looks again when the back button brings the page back', async ({ page }) => {
  // Browsers keep a page as it was for this button, but not when Playwright runs them. So this only
  // tells the page what it would get to know then.
  const comeBack = () =>
    page.evaluate(() => {
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await comeBack();
  await expect(ready(page)).toBeVisible();

  // Once there is a newer version, the page may have lost its files. In WebKit it then still turns
  // to the service worker it had before. That one is gone and does not answer.
  await page.evaluate(() => {
    ServiceWorker.prototype.postMessage = () => {};
  });
  await comeBack();
  await expect(ready(page)).toBeHidden();
});

test('if the browser cannot get at what it has saved, the website still comes from the server', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright gets into service workers only there');
  await page.goto('./#start');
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
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByText('Solved today: 1')).toBeVisible();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByRole('link', { name: 'Solve a puzzle' })).toBeVisible();
  await expect(ready(page)).toBeHidden();
});

test('it is also true for a page that has been loaded without the service worker', async ({
  page,
  browserName,
  website,
}) => {
  test.skip(browserName !== 'chromium', 'Playwright can do that only there');
  await page.goto('./#start');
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
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await page.evaluate(showNewVersion);
  const files = website.files;
  website.publish('dist-e2e-next');
  const visit = await page.context().newPage();
  await visit.goto('./#start');
  await expect(newVersion(page)).toBeAttached();
  await hardReload(visit);
  await expect(ready(visit)).toBeVisible();
  expect(await gets(page, files)).toEqual(files);
});

test('a new version comes with the next visit and leaves a puzzle alone that has begun', async ({
  page,
  website,
}) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await expect(page.getByRole('status')).toHaveText(/^Find the best move/);

  await page.evaluate(showNewVersion);
  const files = website.files;
  website.publish('dist-e2e-next');
  website.asked.clear();
  // Whoever comes first makes the browser look for it.
  const visit = await page.context().newPage();
  await visit.goto('./#sources');
  await expect(version(visit)).toContainText(builtFrom().slice(0, 7));
  await expect(newVersion(page)).toBeAttached();
  // The puzzles are the same as before, so nobody has to load them again.
  expect([...website.asked].filter(isPuzzles)).toEqual([]);
  await visit.reload();
  await expect(version(visit)).toContainText('next');
  // By now it could have cleared away what the first page still needs.
  await visit.getByRole('link', { name: 'Freibauer' }).click();
  await expect(ready(visit)).toBeVisible();
  expect(await gets(page, files)).toEqual(files);
  await solveOwnPuzzle(page);
  await expect.poll(() => page.evaluate(countResults)).toBe(1);
  await page.reload();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByText('Solved today: 1')).toBeVisible();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Sources' }).click();
  await expect(version(page)).toContainText('next');
});

test('a page that starts while a new version arrives keeps its files as well', async ({
  page,
  website,
}) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await page.addInitScript(showNewVersion);
  // From the next visit on, it takes a while until the page turns to its service worker.
  await page.addInitScript(() => {
    const { ready } = navigator.serviceWorker;
    const later = new Promise((done) => addEventListener('go-on', done)).then(() => ready);
    Object.defineProperty(navigator.serviceWorker, 'ready', { value: later });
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

test('a page keeps its files if one with a newer version is closed while it starts', async ({
  page,
  website,
}) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await page.evaluate(showNewVersion);
  const { files } = website;
  website.publish('dist-e2e-next');
  const visit = await page.context().newPage();
  await visit.goto('./#start');
  await expect(newVersion(page)).toBeAttached();

  // The service worker has to fetch something first, and by then the newer page is gone.
  const gone = website.files.find(isPuzzles)!;
  await clearAway(page, gone);
  const arrival = Promise.withResolvers<void>();
  website.delays.set(gone, arrival.promise);
  website.asked.clear();
  await visit.reload();
  await expect.poll(() => website.asked.has(gone)).toBe(true);
  await visit.close();
  arrival.resolve();
  // What it does now is over in no time.
  await page.waitForTimeout(500);
  expect(await gets(page, files)).toEqual(files);
});

test('the files of older versions go once nobody needs them, and nothing else', async ({
  page,
  website,
}) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  // All websites of an account share this storage. What it says is no business of the app.
  await page.evaluate(async () => {
    const theirs = await caches.open('another website');
    await theirs.put('theirs.txt', new Response('Theirs'));
  });
  expect(await gets(page, ['theirs.txt'])).toEqual([]);
  expect(await kept(page)).toHaveLength(2);

  await page.addInitScript(showNewVersion);
  website.publish('dist-e2e-next');
  await page.reload();
  await expect(newVersion(page)).toBeAttached();
  expect(await kept(page)).toHaveLength(3);
  await page.reload();
  await expect.poll(() => kept(page)).toEqual(['another website', 'freibauer next']);
});

test('a worker still sees what follows the # in its address', async ({ page, website }) => {
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  await website.stop();
  await page.goto('./e2e/pages/worker.html');
  await expect(page.locator('body')).toHaveText('#engine.wasm');
});

test('version.json names the commit that is online, whatever the browser has saved', async ({
  page,
  website,
}) => {
  const online = () =>
    page.evaluate(async () => (await fetch('version.json', { cache: 'no-store' })).json());
  await page.goto('./#start');
  await expect(ready(page)).toBeVisible();
  const { commit } = await online();
  // It need not be the latest one, because somebody may have made another while the tests run.
  const known = execFileSync('git', ['rev-parse', '--verify', `${commit}^{commit}`]);
  expect(known.toString().trim()).toBe(commit);
  website.publish('dist-e2e-next');
  expect(await online()).toEqual({ commit: 'next' });
  await website.stop();
  await expect(online()).rejects.toThrow();
});

test.describe('in a browser that saves nothing', () => {
  test.use({ serviceWorkers: 'block' });

  /** Until this is over, nobody gets any puzzles. */
  const holdPuzzles = ({ files, delays }: Website, until: Promise<void>) =>
    files.filter(isPuzzles).forEach((file) => delays.set(file, until));
  const missing = (page: Page) => page.getByText('The puzzles could not be loaded');
  const retry = (page: Page) => page.getByRole('button', { name: 'Try again' }).click();

  test('trying again gets the new version as soon as there is one', async ({ page, website }) => {
    await page.goto('./#start');
    holdPuzzles(website, notFound());
    await page.getByRole('link', { name: 'Solve a puzzle' }).click();
    await expect(missing(page)).toBeVisible();
    // From now on, the browser might remember which version was online.
    await retry(page);
    await expect(missing(page)).toBeVisible();

    website.publish('dist-e2e-next');
    // Here, the puzzles have the same name in both versions. The old page must not get them.
    const { promise, resolve } = Promise.withResolvers<void>();
    holdPuzzles(website, promise);
    page.once('domcontentloaded', () => resolve());
    await retry(page);
    await solveOwnPuzzle(page);
    await page.goto('./#sources');
    await expect(version(page)).toContainText('next');
  });

  test('before the new version comes, a result that had no room is kept', async ({
    page,
    website,
  }) => {
    await page.goto('./#start');
    const storage = await page.evaluateHandle(fillStorage);
    await page.getByRole('link', { name: 'Solve a puzzle' }).click();
    await solveOwnPuzzle(page);
    await expect(page.getByText('Not saved')).toBeVisible();

    website.publish('dist-e2e-next');
    holdPuzzles(website, notFound());
    await page.getByRole('button', { name: 'Next puzzle' }).click();
    await expect(missing(page)).toBeVisible();
    await storage.evaluate(({ makeRoom }) => makeRoom());
    const newPage = page.waitForEvent('load');
    await retry(page);
    await newPage;
    await page.getByRole('link', { name: 'Freibauer' }).click();
    await page.getByRole('link', { name: 'Profile' }).click();
    await expect(page.getByText('In total: 1')).toBeVisible();
  });

  test('trying again leaves the page alone without a new version or the internet', async ({
    page,
    website,
  }) => {
    await page.goto('./#start');
    await page.evaluate(() => (document.documentElement.id = 'same-page'));
    holdPuzzles(website, notFound());
    await page.getByRole('link', { name: 'Solve a puzzle' }).click();
    await expect(missing(page)).toBeVisible();

    const staysThere = async () => {
      await retry(page);
      await expect(missing(page)).toBeVisible();
      await expect(page.locator('#same-page')).toBeAttached();
    };
    await staysThere();
    // An error says nothing about versions.
    for (const error of [
      { status: 500, json: { commit: 'next' } },
      { status: 200, json: { message: 'error' } },
    ]) {
      await page.route('**/version.json', (route) => route.fulfill(error), { times: 1 });
      await staysThere();
    }
    await website.stop();
    await staysThere();
  });
});

test('it also works after the browser was closed', async ({
  playwright,
  browserName,
  website,
}, testInfo) => {
  website.cacheControl = 'no-store';
  const profile = testInfo.outputPath('profile');
  await (await openFrom(profile, playwright[browserName], website)).context().close();
  await website.stop();
  await (await openFrom(profile, playwright[browserName], website)).context().close();
});

test('nothing of an older version stays on the disk if the browser is closed soon', async ({
  playwright,
  browserName,
  website,
}, testInfo) => {
  test.skip(browserName !== 'webkit', 'This is about a mistake of WebKit');
  const profile = testInfo.outputPath('profile');
  // What is larger than 4 kB, or 16 on a Mac, WebKit keeps in two files. In a version with a shorter
  // name, there may be one less of these.
  const saved = () =>
    readdirSync(join(profile, 'CacheStorage'), { recursive: true, withFileTypes: true }).filter(
      (entry) => entry.isFile() && !entry.name.endsWith('-blob'),
    ).length;
  await (await openFrom(profile, playwright.webkit, website)).context().close();
  const before = saved();

  website.publish('dist-e2e-next');
  const page = await openFrom(profile, playwright.webkit, website);
  await expect(async () => {
    await page.reload();
    await expect(ready(page)).toBeVisible();
    expect(await kept(page)).toEqual(['freibauer next']);
  }).toPass();
  await page.context().close();
  expect(saved()).toBe(before);
});
