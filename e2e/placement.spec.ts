import { expect, test, type Locator, type Page } from '@playwright/test';
import { measuredAreas } from '../src/exercise/puzzle';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { ScreenBoard } from './support/board';
import { skipDemo } from './support/demo';
import { replaceEngine } from './support/engine';
import { goodStart, suggests } from './support/home';
import { packs } from './support/packs';
import {
  blockStorage,
  countResults,
  fillStorage,
  keepStorageBusy,
  readIn,
} from './support/progress';
import { stopAfterWrongMove } from './support/puzzle';
import {
  afterRook,
  answer,
  currentPuzzle,
  forTheTest,
  play,
  positionOf,
  servePuzzles,
  showsOutcome,
} from './support/round';
import { hasTab, tab, type Tab } from './support/tabs';
import {
  enlargeLetters,
  everythingFits,
  isInSight,
  largeLettersFit,
  nothingOutside,
  putIntoDock,
} from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const question = (page: Page) =>
  page.getByRole('heading', { name: 'How well do you play, roughly?' });

test('a new player says how well they play, takes the whole test and gets a rating', async ({
  page,
}) => {
  // Twenty puzzles take a while.
  test.setTimeout(60_000);
  await servePuzzles(page, forTheTest);
  await page.goto('./');
  await expect(question(page)).toBeVisible();
  // No answer is better than another one, so this key gives none.
  await page.keyboard.press('Enter');
  await expect(question(page)).toBeVisible();
  await page.getByRole('button', { name: 'I play now and then' }).click();
  const header = page.getByRole('banner');
  const played = new Set<string>();
  for (let place = 1; place <= 20; place++) {
    await expect(header).toContainText(`${place} of 20`);
    played.add(await answer(page, () => ![2, 5, 9, 14, 20].includes(place)));
    await page.getByRole('button', { name: place < 20 ? 'Next puzzle' : 'Outcome' }).click();
  }
  expect(played.size, 'no puzzle comes twice').toBe(20);

  const outcome = {
    title: '15 of 20 solved',
    // Another program has found these numbers, by a search for the most likely strength.
    Rating: '1596 ± 179',
    Tactics: '1948 ± 530',
    Calculation: '1358 ± 262',
    Endgame: '1667 ± 345',
    'Strategy (its own scale)': '–',
  };
  await showsOutcome(page, outcome);
  await page.reload();
  await showsOutcome(page, outcome);

  // There is only one test. It is followed by practice, and never by another round of the same.
  await expect(page.getByRole('button', { name: 'Another round' })).toBeHidden();
  await page.getByRole('link', { name: 'Continue' }).click();
  await suggests(page, 'Calculation: Long lines', 'Calculation may be your weakest area.');
});

/** From easy to hard, so that the next one depends on everything the player has done or said. */
const spread = (index: number) => 600 + 100 * index;

test('a test that is interrupted goes on with the same puzzle, and asks nothing again', async ({
  page,
}) => {
  await servePuzzles(page, forTheTest, spread);
  await page.goto('./');
  // Whoever solves much less than they have said gets another puzzle now if that was forgotten.
  await page.getByRole('button', { name: 'I play in a club' }).click();
  await play(page, [false, false, false, false, false]);
  const header = page.getByRole('banner');
  await expect(header).toContainText('6 of 20');
  const sixth = await currentPuzzle(page);

  await page.reload();
  await expect(header).toContainText('6 of 20');
  expect(await currentPuzzle(page)).toBe(sixth);
  // Whoever leaves the test finds the rest of it on the start page.
  await tab(page, 'Start').click();
  const rest = await suggests(
    page,
    'Placement test',
    '15 more puzzles, and you know where you stand.',
    'Continue',
  );
  await rest.click();
  await expect(header).toContainText('6 of 20');
  expect(await answer(page, () => true)).toBe(sixth);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(header).toContainText('7 of 20');
  // It is the first thing in its tab as well, as long as it is not over.
  const seventh = await currentPuzzle(page);
  await tab(page, 'Practise').click();
  await expect(page.getByText('Go on with puzzle 7 of 20')).toBeVisible();
  await page.getByRole('main').getByRole('link').first().click();
  await expect(header).toContainText('7 of 20');
  expect(await currentPuzzle(page)).toBe(seventh);
});

test('in two windows, it is one test', async ({ page, context }) => {
  const other = await context.newPage();
  for (const window of [page, other]) {
    await servePuzzles(window, forTheTest);
    await window.goto('./');
    await expect(question(window)).toBeVisible();
  }
  await page.getByRole('button', { name: 'I play regularly' }).click();
  await play(page, [true]);
  await expect(page.getByRole('banner')).toContainText('2 of 20');

  // The question is still there in the other one, but the test has begun by now.
  await other.getByRole('button', { name: 'I know the rules' }).click();
  await expect(other.getByRole('banner')).toContainText('2 of 20');
  await play(other, [true, true]);
  await expect(other.getByRole('banner')).toContainText('4 of 20');

  // This one still has a puzzle on the board that is done already. It does not count twice.
  await play(page, [true]);
  await expect(page.getByRole('banner')).toContainText('4 of 20');
});

test('whoever skips the test gets a mixed round, and is not asked again after it has begun', async ({
  page,
}) => {
  await servePuzzles(page);
  await page.goto('./');
  await page.getByRole('link', { name: 'Skip the test' }).click();
  const header = page.getByRole('banner');
  await expect(header).toContainText('1 of 10');
  // Nothing has been solved yet, so there is nothing instead of the test.
  await tab(page, 'Start').click();
  await suggests(page, 'Placement test', '20 puzzles show you where you stand.');
  await page.goto('./');
  await expect(question(page)).toBeVisible();

  await page.getByRole('link', { name: 'Skip the test' }).click();
  await answer(page, () => true);
  await expect.poll(() => page.evaluate(countResults)).toBe(1);
  await page.goBack();
  await suggests(page, ...goodStart);
  await page.reload();
  await suggests(page, ...goodStart);
  await expect(question(page)).toBeHidden();
});

test('a test that was skipped halfway can be finished later', async ({ page }) => {
  test.setTimeout(60_000);
  await servePuzzles(page, forTheTest);
  await page.goto('./');
  await page.getByRole('button', { name: 'I don’t know' }).click();
  await play(page, [true, false, true]);
  const header = page.getByRole('banner');
  await expect(header).toContainText('4 of 20');
  await page.getByRole('link', { name: 'Skip the test' }).click();
  await expect(header).toContainText('1 of 10');
  await answer(page, () => true);
  await expect.poll(() => page.evaluate(countResults)).toBe(4);
  await page.goto('./#practice');
  await expect(page.getByText('Go on with puzzle 4 of 20')).toBeVisible();
  await page.getByRole('link', { name: 'Placement test' }).click();
  await expect(header).toContainText('4 of 20');
  await play(page, [true]);

  // From now on, the test is the last thing the player has done. So it comes first again.
  await page.goto('./');
  await expect(header).toContainText('5 of 20');
  await play(page, Array(15).fill(true));
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('19 of 20 solved');
  await page.goto('./#practice');
  await expect(page.getByRole('listitem').first()).toContainText('Mixed round');
  await expect(page.getByText('Placement test')).toBeHidden();
});

test('whoever has never taken the test can do so later', async ({ page }) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./#practice');
  await page.getByRole('link', { name: 'Placement test' }).click();
  await expect(question(page)).toBeVisible();
});

test('the answer decides how hard the first puzzle is', async ({ page }) => {
  // The ratings where the packs begin that come with the app
  for (const [words, from] of [
    ['I know the rules', '0800'],
    ['I play now and then', '1200'],
    ['I play regularly', '1600'],
    ['I play in a club', '2000'],
    ['I don’t know', '1100'],
  ] as const) {
    // As long as nothing is solved, it asks again whenever the app starts.
    await page.goto('./');
    const request = page.waitForRequest(packs);
    await page.getByRole('button', { name: words }).click();
    expect(packs.exec((await request).url())!.slice(1, 3), words).toEqual(['tactics', from]);
  }
});

test('only the first click on an answer counts', async ({ page }) => {
  const loaded: number[] = [];
  page.on('request', (request) => {
    const from = packs.exec(request.url())?.[2];
    if (from) loaded.push(Number(from));
  });
  await page.goto('./');
  await expect(question(page)).toBeVisible();
  // The app has a look at the results first, and after many years that takes a while.
  const storage = await page.evaluateHandle(keepStorageBusy);
  await page.getByRole('button', { name: 'I know the rules' }).click();
  await page.getByRole('button', { name: 'I play in a club' }).click();
  await storage.evaluate(({ release }) => release());
  await expect(page.getByRole('banner')).toContainText('1 of 20');
  expect(loaded, 'the pack with easy puzzles, and no other').toEqual([800]);
});

/** A test that was taken on another device, up to this puzzle. */
const begun = (done: number): string =>
  toFile(
    Array.from({ length: done }, (_, i): Result => ({
      version: 1,
      id: `earlier-${i}`,
      device: 'another one',
      time: Date.UTC(2026, 0, 1, 12, i),
      kind: 'test',
      round: 'the test',
      selfAssessment: 1300,
      puzzle: { id: `earlier-${i}`, rating: 1400, deviation: 80, area: measuredAreas[i % 3]! },
      solved: true,
      duration: 5000,
    })),
  );

test('whoever leaves after the last puzzle has still finished the test', async ({
  page,
  context,
}) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./#progress');
  await readIn(page, begun(19));
  await expect(page.getByRole('status')).toHaveText('New results: 19');
  await page.goto('./');
  await expect(page.getByRole('banner')).toContainText('20 of 20');
  await answer(page, () => true);
  await expect(page.getByRole('button', { name: 'Outcome' })).toBeVisible();
  await expect.poll(() => page.evaluate(countResults)).toBe(20);

  // In a new window, the app starts as on any other day.
  const later = await context.newPage();
  await later.goto('./');
  await expect(later.getByRole('link', { name: 'Sources' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('20 of 20 solved');
});

test('a wrong move in the test shows what it costs as it always does, and counts once', async ({
  page,
}) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./#progress');
  await readIn(page, begun(18));
  await expect(page.getByRole('status')).toHaveText('New results: 18');
  await page.goto('./');
  await replaceEngine(page, ...afterRook);
  const header = page.getByRole('banner');
  await expect(header).toContainText('19 of 20');
  const id = await answer(page, () => false);
  await stopAfterWrongMove(page);
  await expect(page.getByText('The opponent’s reply')).toBeVisible();
  await page.clock.runFor(1200);
  await expect(page.getByRole('status')).toHaveText('Just a missed chance');
  // That still stands there when the board is back, until the solution begins.
  await new ScreenBoard(page).watchUntil((seen) => seen.at(-1) === positionOf(id));
  await expect(page.getByRole('status')).toHaveText('Just a missed chance');
  await page.clock.runFor(10_000);
  await expect(page.getByRole('status')).toHaveText('Solution: Mate');
  await expect(header).toContainText('19 of 20');

  await page.clock.resume();
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(header).toContainText('20 of 20');
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('19 of 20 solved');
});

test('without a place to keep results, the test goes on until the app starts again', async ({
  page,
}) => {
  await page.addInitScript(blockStorage);
  await servePuzzles(page, forTheTest);
  await page.goto('./');
  await page.getByRole('button', { name: 'I know the rules' }).click();
  await play(page, [true, false]);
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await tab(page, 'Start').click();
  await suggests(
    page,
    'Placement test',
    '18 more puzzles, and you know where you stand.',
    'Continue',
  );
  await page.goBack();
  await expect(page.getByRole('banner')).toContainText('3 of 20');
  await page.reload();
  await expect(question(page)).toBeVisible();
});

test('where no room is left, the outcome of the test says so until the page is loaded again', async ({
  page,
}) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./#progress');
  await readIn(page, begun(19));
  await expect(page.getByRole('status')).toHaveText('New results: 19');
  await page.goto('./');
  const header = page.getByRole('banner');
  await expect(header).toContainText('20 of 20');
  await page.evaluateHandle(fillStorage);
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('20 of 20 solved');
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  // The last puzzle is missing then, so it comes again.
  await page.reload();
  await expect(header).toContainText('20 of 20');
  await expect(page.getByRole('alert')).toBeHidden();
});

test('nobody sees the wrong page while the results are still being read', async ({
  page,
  context,
}) => {
  const exercise = (window: Page) => window.getByRole('link', { name: 'Endgame: Pawns' });
  /**
   * Opens the app and checks that only the tabs are there until this comes, and that none of them
   * says where they are. What comes then does not move them.
   */
  const opensWith = async (first: (window: Page) => Locator, itsTab: Tab): Promise<Page> => {
    const storage = await page.evaluateHandle(keepStorageBusy);
    const window = await context.newPage();
    await window.goto('./');
    const tabs = window.getByRole('navigation').getByRole('link');
    await expect(tabs).toHaveCount(5);
    await expect(window.getByRole('main')).toHaveText('', { useInnerText: true });
    await expect(tabs.and(window.locator('[aria-current]'))).toHaveCount(0);
    const places = () =>
      tabs.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()));
    const before = await places();
    await storage.evaluate(({ release }) => release());
    await expect(first(window)).toBeVisible();
    await hasTab(window, itsTab);
    expect(await places()).toEqual(before);
    return window;
  };
  await page.goto('./#progress');
  await opensWith(question, 'Practise');
  await readIn(page, begun(20));
  await expect(page.getByRole('status')).toHaveText('New results: 20');
  const window = await opensWith(exercise, 'Start');

  // On the way back, the page before stays until then.
  await exercise(window).click();
  await skipDemo(window);
  const header = window.getByRole('banner');
  await expect(header).toContainText('1 of 10');
  const storage = await page.evaluateHandle(keepStorageBusy);
  await window.goBack();
  await window.evaluate(() => new Promise(requestAnimationFrame));
  await expect(header).toContainText('1 of 10');
  await storage.evaluate(({ release }) => release());
  await expect(exercise(window)).toBeVisible();
});

test('with letters twice as large, the board is still no wider than the page', async ({ page }) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./');
  await expect(question(page)).toBeVisible();
  await largeLettersFit(page);
  await enlargeLetters(page);
  await page.getByRole('button', { name: 'I don’t know' }).click();
  await currentPuzzle(page);
  const { x, width } = (await page.getByRole('main').boundingBox())!;
  expect(await page.locator('cg-board').boundingBox()).toMatchObject({ x, width });
});

test.describe('in German', () => {
  // It has the longer words.
  test.use({ locale: 'de-DE' });

  const start = (page: Page) => page.getByRole('button', { name: 'Weiß nicht' }).click();

  test('nobody has to scroll, neither for the question nor in the test', async ({ page }) => {
    await servePuzzles(page, forTheTest);
    // There the question needs the most room, because something else stands below it.
    await putIntoDock(page);
    await page.goto('./');
    await expect(page.getByText('Schon im Browser geübt?')).toBeVisible();
    await everythingFits(page, '#test, the question');
    await start(page);
    await currentPuzzle(page);
    await everythingFits(page, '#test, a puzzle');
    await answer(page, () => false);
    await expect(page.getByRole('button', { name: 'Nächste Aufgabe' })).toBeVisible();
    await everythingFits(page, '#test, a puzzle');
    await largeLettersFit(page);
  });

  // The windows in which the board is measured in `e2e/board-width.spec.ts`, but the first one is high
  // enough for the whole page, and two more
  for (const [width, height] of [
    [360, 640],
    [480, 640],
    [496, 720],
    [500, 758],
    [590, 758],
    [800, 758],
    [800, 960],
    [1000, 668],
    [1280, 688],
    [1470, 891],
    [1280, 752],
    [1280, 600],
  ] as const) {
    test(`everything fits, and the way out stays where it is: ${width} x ${height} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      let load = () => {};
      const loading = new Promise<void>((done) => (load = done));
      await servePuzzles(page, forTheTest);
      await page.route(packs, async (route) => {
        await loading;
        await route.fallback();
      });
      await page.goto('./');
      await replaceEngine(page, ...afterRook);
      const skip = page.getByRole('link', { name: 'Test überspringen' });
      await expect(skip).toBeInViewport({ ratio: 1 });

      await start(page);
      await expect(page.getByRole('button', { name: 'Weiß nicht' })).toBeHidden();
      await expect(skip).toBeInViewport({ ratio: 1 });
      const place = await skip.boundingBox();
      const isUnchanged = async () => {
        await nothingOutside(page);
        expect(await skip.boundingBox()).toEqual(place);
        await isInSight(skip);
      };
      await isUnchanged();
      load();
      await expect(page.getByText('1 von 20')).toBeInViewport({ ratio: 1 });
      const status = page.getByRole('status');
      await expect(status).toHaveText('Finde den besten Zug für Weiß');
      await isUnchanged();
      await answer(page, () => false);
      await expect(page.getByRole('button', { name: 'Nächste Aufgabe' })).toBeInViewport({
        ratio: 1,
      });
      await isUnchanged();
      await stopAfterWrongMove(page);
      await expect(page.getByText('Antwort des Gegners')).toBeInViewport({ ratio: 1 });
      await isUnchanged();
      await page.clock.runFor(1200);
      await expect(status).toHaveText('Nur eine Chance verpasst');
      await expect(page.getByText('So kann es weitergehen')).toBeInViewport({ ratio: 1 });
      await isUnchanged();
    });
  }
});
