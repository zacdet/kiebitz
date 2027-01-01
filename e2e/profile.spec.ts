import { expect, test, type Locator, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import type { Box } from './support/board';
import { brightness, contrast, contrastBetween } from './support/colours';
import { choose } from './support/language';
import { countedGames } from './support/game';
import { manyGames } from './support/openings';
import { playerAfter, pointsOf, progressAfter } from './support/profile';
import { blockStorage, keep, keepStorageBusy, readIn } from './support/progress';
import { answer, servePuzzles } from './support/round';
import { arrow, hasTab, isCalled, tab } from './support/tabs';
import { enlargeLetters, everythingInReach } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

/** What helps to read the page, once there is something to see */
const legend = [
  'Your true strength is very likely somewhere in the green strip.',
  'Pale: not sure yet',
  'your average',
];

// Another program has found these numbers, by a search for the most likely strength.
const start = 'Start: 1622 ± 181';
const players = [
  {
    name: 'who is not sure about anything yet',
    results: playerAfter(4),
    rating: '1501 ± 102',
    areas: {
      Tactics: ['3 of 5'],
      Calculation: ['3 of 5'],
      Endgame: ['3 of 5'],
      Strategy: ['3 of 5', 'its own scale'],
    },
  },
  {
    name: 'who is probably weaker in one area',
    results: playerAfter(12),
    rating: '1472 ± 68',
    areas: {
      Tactics: ['4 of 5'],
      Calculation: ['2 of 5', 'probably weaker'],
      Endgame: ['3 of 5'],
      Strategy: ['3 of 5', 'its own scale'],
    },
  },
  {
    name: 'who has a clear weakness',
    results: playerAfter(40),
    rating: '1486 ± 52',
    areas: {
      Tactics: ['4 of 5'],
      Calculation: ['2 of 5', 'Weakness'],
      Endgame: ['3 of 5'],
      Strategy: ['3 of 5', 'its own scale'],
    },
  },
];

for (const { name, results, rating, areas } of players) {
  test(`shows a player ${name}`, async ({ page }, testInfo) => {
    await openWith(page, results);
    await shows(page, rating, areas);
    for (const text of legend) await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByRole('img', { name: 'Start' })).toHaveAccessibleName(start);
    await page.screenshot({ path: testInfo.outputPath('profile.png') });
  });
}

// Below 1200 and above 1800, a mixed round has no puzzles on strategy.
for (const { name, results, rating, strategy } of [
  {
    name: 'who is too weak for strategy',
    results: progressAfter(4, { tactics: 1000, calculation: 1000, endgame: 1000 }, 3),
    rating: '1011 ± 94',
    strategy: ['still empty', 'starts at a rating of 1200'],
  },
  {
    name: 'who is too strong for strategy',
    results: progressAfter(4, { tactics: 2000, calculation: 2000, endgame: 2000 }, 19),
    rating: '2014 ± 94',
    strategy: ['still empty', 'only up to a rating of 1800'],
  },
  {
    name: 'who is too strong for strategy by now',
    results: progressAfter(
      4,
      { tactics: 2000, calculation: 2000, endgame: 2000, strategy: 1750 },
      3,
    ),
    rating: '2012 ± 101',
    strategy: ['2 of 5', 'its own scale'],
  },
]) {
  test(`shows a player ${name}`, async ({ page }) => {
    await openWith(page, results);
    await shows(page, rating, {
      Tactics: ['3 of 5'],
      Calculation: ['3 of 5'],
      Endgame: ['3 of 5'],
      Strategy: strategy,
    });
  });
}

test('shows how to begin as long as there is nothing to see', async ({ page }, testInfo) => {
  await openWith(page, []);
  await shows(page, '–', {
    Tactics: ['still empty'],
    Calculation: ['still empty'],
    Endgame: ['still empty'],
    Strategy: ['still empty', 'its own scale'],
  });
  for (const text of legend) await expect(page.getByText(text)).toBeHidden();
  await expect(page.getByRole('img', { name: 'Start' })).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('profile.png') });

  // Whoever has not solved anything yet has left out the test, and that helps the most here.
  await page.getByRole('link', { name: 'To the test' }).click();
  await expect(page.getByRole('heading', { name: 'How well do you play, roughly?' })).toBeVisible();
  await tab(page, 'Profile').click();
  await isCalled(page, 'Profile');
});

for (const [colorScheme, forcedColors] of [
  ['light', 'none'],
  ['dark', 'none'],
  ['light', 'active'],
  ['dark', 'active'],
] as const) {
  const forced = forcedColors === 'active' ? ', with the colours of the system' : '';
  test(`the surer something is, the less pale it looks, in the ${colorScheme}${forced}`, async ({
    page,
    browserName,
  }) => {
    test.skip(!!forced && browserName !== 'chromium', 'Only Chromium can imitate this.');
    await page.emulateMedia({ colorScheme, forcedColors });
    const seen: number[] = [];
    for (const { results } of players) {
      await openWith(page, results);
      const { x, y, width, height } = await placeInSight(bars(page).nth(1));
      const [filled, empty] = [0.1, 0.9].map((part) => ({
        x: x + part * width,
        y: y + height / 2,
      }));
      seen.push(await contrastBetween(page, filled!, empty!));
      // The frame of the last box, from the inside to the outside
      const frame = { x: x + width - 3, y: y + height / 2, width: 6, height: 2 };
      expect(await contrast(page, frame)).toBeGreaterThan(3);
      if (seen.length > 1) continue;
      // In front of the words about it, there is a box that looks the same.
      const words = (await page.getByText('Pale: not sure yet').boundingBox())!;
      const sample = { x: words.x + 4, y: words.y + words.height / 2 };
      expect(await contrastBetween(page, sample, filled!)).toBe(1);
    }
    const [unsure, probable, sure] = seen;
    expect(unsure).toBeGreaterThan(3);
    expect(probable! / unsure!).toBeGreaterThan(1.5);
    expect(sure! / probable!).toBeGreaterThan(1.5);
  });
}

test('as many boxes look filled as the page says, and three are the average', async ({ page }) => {
  await openWith(page, playerAfter(40));
  await expect(bars(page)).toHaveCount(4);
  const filled: number[] = [];
  for (const bar of await bars(page).all()) {
    const { x, y, width, height } = await placeInSight(bar);
    const places = [0.5, 1.5, 2.5, 3.5, 4.5].map((box) => x + (box * width) / 5);
    const boxes: number[] = [];
    for (const x of places) boxes.push(await brightness(page, { x, y: y + height / 2 }));
    // The last one is empty everywhere.
    filled.push(boxes.filter((box) => box < boxes[4]! - 0.1).length);
    if (filled.length > 1) continue;
    const average = (await page.getByText('your average').boundingBox())!;
    expect(Math.abs(average.x + average.width / 2 - places[2]!)).toBeLessThan(1);
  }
  expect(filled).toEqual([4, 2, 3, 3]);
});

test('the trail leads from the first rating up to the pawn', async ({ page }) => {
  await openWith(page, playerAfter(40));
  const rank = (await page.getByRole('img', { name: 'Start' }).boundingBox())!;
  const pawn = (await page.locator('piece.pawn').boundingBox())!;
  const line = await pointsOf(page, 'polyline');
  const ends = [line.at(0)!, line.at(-1)!];
  const [first, last] = ends.map(({ x, y }) => ({
    rating: 600 + (1600 * (x - rank.x)) / rank.width,
    height: (rank.y + rank.height - y) / rank.height,
  }));
  expect(Math.abs(first!.rating - 1622)).toBeLessThan(5);
  expect(first!.height).toBeCloseTo(0);
  expect(Math.abs(last!.rating - 1486)).toBeLessThan(5);
  expect(last!.height).toBeCloseTo(1);
  expect(Math.abs(ends[1]!.x - (pawn.x + pawn.width / 2))).toBeLessThan(1);
  expect(Math.abs(pawn.y + pawn.height - rank.y)).toBeLessThan(1);
});

test('shows the same rating as the outcome, even without a place to keep results', async ({
  page,
}) => {
  await page.addInitScript(blockStorage);
  await servePuzzles(page, { measured: 2, strategy: 0 });
  await page.goto('./#mixed');
  for (const button of ['Next puzzle', 'Outcome']) {
    await answer(page, () => true);
    await page.getByRole('button', { name: button }).click();
  }
  await expect(page.getByRole('definition').first()).toHaveText('1790 ± 627');
  await page.getByRole('main').getByRole('link', { name: 'Profile' }).click();
  await isCalled(page, 'Profile');
  await expect(page.getByRole('definition').first()).toHaveText('1790 ± 627');
  await expect(page.getByRole('alert')).toHaveText(['Not saved', 'Your games could not be loaded']);
});

test('counts what another window has added, and shows the old numbers until then', async ({
  page,
  context,
}) => {
  await openWith(page, playerAfter(4));
  const rating = page.getByRole('definition').first();
  await expect(rating).toHaveText('1501 ± 102');
  const other = await context.newPage();
  await other.goto('./#progress');
  await readIn(other, toFile(playerAfter(12)));
  await expect(other.getByRole('status')).toHaveText('New results: 80');

  const storage = await page.evaluateHandle(keepStorageBusy);
  // The player comes back to this window.
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(rating).toHaveText('1501 ± 102');
  await storage.evaluate(({ release }) => release());
  await expect(rating).toHaveText('1472 ± 68');
  await expect(page.getByText('probably weaker')).toBeVisible();
});

test('a weaker area leads straight to its exercises, and any other leads nowhere', async ({
  page,
}) => {
  const links = page.getByRole('term').getByRole('link');
  await openWith(page, playerAfter(4));
  await expect(bars(page)).toHaveCount(4);
  await expect(links).toHaveCount(0);

  await openWith(page, playerAfter(12));
  await expect(links).toHaveText(['Calculation']);
  await links.click();
  // Its exercises are the first thing to see there, right below the bar at the top.
  const area = page.getByRole('heading', { name: 'Calculation' });
  await expect(area).toBeVisible();
  const { height } = (await page.getByRole('banner').boundingBox())!;
  const isBelowTheBar = () =>
    expect.poll(async () => Math.abs((await area.boundingBox())!.y - height)).toBeLessThan(2);
  await isBelowTheBar();
  await expect(page.getByRole('link', { name: 'Long lines' })).toBeInViewport({ ratio: 1 });
  // This is still the first page of its tab, so there is no way back to it.
  await hasTab(page, 'Practise');
  await expect(arrow(page)).toBeHidden();

  // Whoever leaves and comes back with the browser finds it there, although the keyboard is still in
  // the bar.
  await tab(page, 'Profile').press('Enter');
  await isCalled(page, 'Profile');
  await page.goBack();
  await isCalled(page, 'Practise');
  await expect(tab(page, 'Profile')).toBeFocused();
  await isBelowTheBar();
});

test('everything fits, in every window', async ({ page }) => {
  await openWith(page, playerAfter(12));
  await expect(page.getByText('probably weaker')).toBeVisible();
  // It goes on in German, which has the longer words.
  await everythingInReach(page, '#profile');
  await expect(page.getByText('wahrscheinlich schwächer')).toBeVisible();
});

test('with large letters, the average still runs through all the boxes', async ({ page }) => {
  await openWith(page, playerAfter(12));
  await expect(bars(page)).toHaveCount(4);
  await page.setViewportSize({ width: 360, height: 2000 });
  await enlargeLetters(page);
  const places = await bars(page).evaluateAll((all) =>
    all.map((bar) => bar.getBoundingClientRect().toJSON() as Box),
  );
  // They stand one below the other, and the line goes on right below the first two.
  expect(new Set(places.map(({ x }) => x)).size).toBe(1);
  for (const { x, y, width, height } of places.slice(0, 2)) {
    const below = { x: x + width / 2 - 3, y: y + height + 1, width: 6, height: 2 };
    expect(await contrast(page, below)).toBeGreaterThan(3);
  }
});

/** What is at the very bottom of the profile */
const aboutTheApp = (page: Page) => page.getByRole('main').locator('section').last();

/** Checks that the last box has everything, and that all of it works. */
async function lastBoxWorks(page: Page): Promise<void> {
  const box = aboutTheApp(page);
  await expect(box.getByRole('heading')).toHaveText('Freibauer');
  const [german, english] = ['Deutsch', 'English'].map((name) => box.getByRole('button', { name }));
  await expect(english!).toHaveAttribute('aria-pressed', 'true');
  await choose(page, 'Deutsch');
  await expect(german!).toHaveAttribute('aria-pressed', 'true');
  await expect(box.getByRole('link')).toHaveText([
    'Fortschritt sichern oder einlesen',
    'Quellen und Lizenzen',
  ]);
  await choose(page, 'English');
  for (const [link, name] of [
    ['Back up or read in your progress', 'Progress'],
    ['Sources and licences', 'Sources'],
  ] as const) {
    await box.getByRole('link', { name: link }).click();
    await isCalled(page, name);
    await arrow(page).click();
    await isCalled(page, 'Profile');
  }
}

test('the language, the backup and the sources are there for everybody', async ({ page }) => {
  await openWith(page, []);
  await lastBoxWorks(page);
  await openWith(page, playerAfter(12));
  await expect(page.getByText('probably weaker')).toBeVisible();
  await lastBoxWorks(page);
});

test('they are also there when nothing can be read, and as long as it takes', async ({ page }) => {
  await openWith(page, playerAfter(4));
  await expect(bars(page)).toHaveCount(4);
  const storage = await page.evaluateHandle(keepStorageBusy, 'freibauer');
  await tab(page, 'Start').click();
  await tab(page, 'Profile').click();
  await isCalled(page, 'Profile');
  await expect(bars(page)).toHaveCount(0);
  await lastBoxWorks(page);
  await storage.evaluate(({ release }) => release());

  await page.addInitScript(blockStorage);
  await page.reload();
  await expect(page.getByRole('alert')).toHaveText(['Your games could not be loaded']);
  await lastBoxWorks(page);
});

for (const width of [360, 800]) {
  test(`nothing moves when the Elo comes late, ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./#progress');
    const games = countedGames(Date.now() - 9 * 3_600_000, [4, true], [4, false], [3, true]);
    await readIn(page, toFile(playerAfter(4), games));
    await expect(page.getByRole('status')).toContainText('New or continued games: 3');
    const storage = await page.evaluateHandle(keepStorageBusy, 'freibauer.games');
    await tab(page, 'Profile').click();
    await expect(bars(page)).toHaveCount(4);
    const places = async () => [
      await page.getByRole('img', { name: 'Start' }).boundingBox(),
      await page.getByRole('heading', { name: 'Strengths and weaknesses' }).boundingBox(),
      await page.getByRole('heading', { name: 'Openings' }).boundingBox(),
    ];
    const before = await places();
    // As long as openings may still come, the last box is not in their way.
    await expect(aboutTheApp(page)).not.toBeInViewport();
    await storage.evaluate(({ release }) => release());
    await expect(page.getByRole('term').nth(1)).toHaveText('Elo against the computer');
    expect(await places()).toEqual(before);
  });
}

// In a high window, the last box waits further down than it is in the end. Whoever is at the end of the
// page then stays there, although the page gets shorter.
for (const { change, height, left } of [
  { change: 'higher', height: 640, left: 40 },
  { change: 'lower', height: 1100, left: 0 },
]) {
  test(`whoever is at the last box stays there when what is above it gets ${change}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height });
    await page.goto('./#progress');
    const games = countedGames(Date.now() - 9 * 3_600_000, [4, true], [4, false]);
    await readIn(page, toFile(playerAfter(4), games));
    await expect(page.getByRole('status')).toContainText('New or continued games: 2');
    const { promise: held, resolve: letGo } = Promise.withResolvers<void>();
    await page.route(/\/openings-[\w-]{8}\.json$/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('./#profile');
    await expect(bars(page)).toHaveCount(4);
    const box = aboutTheApp(page);
    await page.evaluate(
      (left) => scrollTo(0, document.documentElement.scrollHeight - innerHeight - left),
      left,
    );
    await expect(box).toBeInViewport();
    const place = async () => Math.round((await box.boundingBox())!.y);
    const before = await place();
    letGo();
    await expect(page.getByRole('region', { name: 'With White' })).toHaveCount(1);
    await expect.poll(place).toBe(before);
  });
}

// Texts of another length make the page longer or shorter above the buttons for the language.
test('whoever changes the language at the end of the page stays there', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await keep(page, playerAfter(20), manyGames);
  await page.goto('./#profile');
  await expect(page.getByRole('region', { name: 'With White' })).toHaveCount(1);
  // Until then, another sentence stands there, which is as long in both languages.
  await expect(page.getByText('Still looking through some of your games')).toHaveCount(0);
  const box = aboutTheApp(page);
  const place = async () => Math.round((await box.boundingBox())!.y);
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  const heights: number[] = [];
  for (const language of ['Deutsch', 'English'] as const) {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const before = await place();
    await choose(page, language);
    await expect(page.locator('html')).toHaveAttribute(
      'lang',
      language === 'Deutsch' ? 'de' : 'en',
    );
    await nextPictures(page);
    expect(await place(), language).toBe(before);
    heights.push(await height());
  }
  // Otherwise, this would show nothing.
  expect(heights[1]).toBeLessThan(heights[0]!);
});

/** Reads a file with these results in and goes on to the profile. */
async function openWith(page: Page, results: Result[]): Promise<void> {
  await page.goto('./#progress');
  await readIn(page, toFile(results));
  const message = results.length > 0 ? 'New results' : 'Nothing new';
  await expect(page.getByRole('status')).toContainText(message);
  await page.goto('./#profile');
}

/** The five boxes of every area that has some */
const bars = (page: Page) => page.getByRole('img', { name: /of 5|still empty/ });

/** Waits until the page has settled. */
const nextPictures = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });

/** Scrolls to something further down, once the page has settled, and says where it is then. */
async function placeInSight(one: Locator): Promise<Box> {
  await one.evaluate(async (one) => {
    const nextPicture = () => new Promise(requestAnimationFrame);
    await nextPicture();
    await nextPicture();
    one.scrollIntoView({ block: 'center' });
    await nextPicture();
  });
  return (await one.boundingBox())!;
}

/**
 * Checks the rating, and for each area how many boxes are filled and what is said about it. This
 * player has no games, so there is nothing to see about the opening.
 */
async function shows(page: Page, rating: string, areas: Record<string, string[]>): Promise<void> {
  await isCalled(page, 'Profile');
  await expect(page.getByRole('term')).toHaveText(['Rating', ...Object.keys(areas)]);
  const boxes = Object.values(areas).map(([filled]) => filled!);
  for (const [i, filled] of boxes.entries()) {
    await expect(bars(page).nth(i)).toHaveAccessibleName(filled);
  }
  // A bar has no text of its own.
  const said = Object.values(areas).flatMap(([, ...words]) => ['', ...words]);
  const solved = /^Solved today: \d+\s*In total: \d+$/;
  await expect(page.getByRole('definition')).toHaveText([rating, solved, ...said]);
  await expect(page.getByText('comes from your own games')).toBeVisible();
}
