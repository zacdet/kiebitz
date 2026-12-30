import { expect, test, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { ScreenBoard } from './support/board';
import { brightness } from './support/colours';
import { solvePuzzles } from './support/home';
import { allPacksOpened, packs } from './support/packs';
import { playerAfter, progressOf } from './support/profile';
import {
  blockStorage,
  countResults,
  fillStorage,
  keep,
  keepStorageBusy,
  readIn,
} from './support/progress';
import { reveal } from './support/puzzle';
import {
  answer,
  currentPuzzle,
  isStrategy,
  openOutcome,
  servePuzzles,
  showsOutcome,
} from './support/round';
import { tab } from './support/tabs';
import { enlargeLetters, largeLettersFit, nothingOutside } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

test('a whole round, and after a restart the rating is still the same', async ({ page }) => {
  // Ten puzzles take a while.
  test.slow();
  await servePuzzles(page);
  // The start page offers it when it is time for one. Whoever wants one now finds it here.
  await page.goto('./#start');
  await tab(page, 'Practise').click();
  await page.getByRole('link', { name: 'Mixed round' }).click();
  const header = page.getByRole('banner');
  const played: string[] = [];
  let solved = false;
  const ends = new Set<number>();
  for (let place = 1; place <= 10; place++) {
    const counter = header.getByText(`${place} of 10`);
    await expect(counter).toBeVisible();
    const { x, width } = (await counter.boundingBox())!;
    ends.add(Math.round(x + width));
    const id = await answer(page, (id) => {
      const before = played.filter((other) => isStrategy(other) === isStrategy(id)).length;
      // Two of the eight that measure go wrong, and one of the two on strategy.
      return (solved = before >= (isStrategy(id) ? 1 : 2));
    });
    if (isStrategy(id)) {
      const status = page.getByRole('status');
      await expect(status).toHaveText(solved ? 'Solved' : 'Not solved');
      // The app names the theme, but claims nothing about the solution.
      await page.clock.fastForward(1000);
      if (!solved) {
        await expect(page.getByText('Theme: Gaining space')).toBeHidden();
        await reveal(page);
      }
      await expect(page.getByText('Theme: Gaining space')).toBeVisible();
      await expect(status).toHaveText(solved ? 'Solved' : 'Solution');
      // The better move must not look like the mistake.
      await expect(status).not.toHaveClass(/\bwrong\b/);
    }
    played.push(id);
    await page.getByRole('button', { name: place < 10 ? 'Next puzzle' : 'Outcome' }).click();
  }
  expect(ends.size, 'the counter stays where it is').toBe(1);
  expect(new Set(played).size, 'no puzzle comes twice').toBe(10);
  expect(played.filter(isStrategy)).toHaveLength(2);

  const outcome = {
    title: '7 of 10 solved',
    // Another program has found these numbers, by a search for the most likely strength.
    Rating: '1592 ± 275',
    Tactics: '1522 ± 397',
    Calculation: '1522 ± 397',
    Endgame: '1790 ± 627',
    'Strategy (its own scale)': '1382 ± 451',
  };
  await showsOutcome(page, outcome);
  await expect(page.getByText(meaning)).toBeVisible();
  await expect(header).not.toContainText('of 10');
  await page.reload();
  await showsOutcome(page, outcome);

  await page.getByRole('button', { name: 'Another round' }).click();
  await expect(header).toContainText('1 of 10');
  expect(played).not.toContain(await answer(page, () => true));
  // Only the test goes on after a restart. A mixed round begins again.
  await page.reload();
  await expect(header).toContainText('1 of 10');
});

test('shows what the round has changed', async ({ page }) => {
  await page.goto('./#progress');
  await readIn(page, toFile(earlier));
  await expect(page.getByRole('status')).toHaveText('New results: 2');
  await servePuzzles(page, { measured: 3, strategy: 0 });
  await page.goto('./#mixed');
  // It is the turn of the endgame, then of tactics and calculation.
  for (const solved of [true, false, true]) {
    await answer(page, () => solved);
    // After the third, no puzzle is left, so the round is over sooner.
    await page.getByRole('button', { name: /Next puzzle|Outcome/ }).click();
  }
  await showsOutcome(page, {
    title: '2 of 3 solved',
    Rating: '1477 ± 310 +56',
    Tactics: '1421 ± 450 −291',
    Calculation: '1421 ± 450 +240',
    // Nothing was known before, so nothing has changed.
    Endgame: '1712 ± 695',
    'Strategy (its own scale)': '–',
  });

  // The pawn stands at the rating, on a rank from 600 to 2200.
  const rank = (await page.locator('.rank').boundingBox())!;
  const pawn = (await page.locator('piece.pawn').boundingBox())!;
  const place = (pawn.x + pawn.width / 2 - rank.x) / rank.width;
  expect(Math.abs(600 + 1600 * place - 1477)).toBeLessThan(5);
});

for (const { how, goOn } of [
  { how: 'a click', goOn: (page: Page) => page.getByRole('link', { name: 'Continue' }).click() },
  { how: 'Enter', goOn: (page: Page) => page.keyboard.press('Enter') },
]) {
  test(`${how} leads on from the outcome of a round`, async ({ page }) => {
    await keep(page, playerAfter(3));
    await openOutcome(page, { round: '3', count: 10 });
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(/of 10 solved$/);
    await goOn(page);
    await expect(page).toHaveURL(/#start$/);
  });
}

test('Enter twice in a row leads to the outcome, and not past it', async ({ page }) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await answer(page, () => true);
  await expect(page.getByRole('button', { name: 'Outcome' })).toBeVisible();
  // The second one comes as soon as the outcome is there. No test could press a key that fast.
  await page.evaluate(async () => {
    const press = () =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      );
    press();
    while (!document.querySelector('main h2')) await new Promise(requestAnimationFrame);
    press();
  });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page).toHaveURL(/#mixed$/);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
  // A new one does something.
  await expect(async () => {
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#start$/, { timeout: 100 });
  }).toPass({ intervals: [600] });
});

test('shows a change in strategy, even if nothing else was known before', async ({ page }) => {
  await page.goto('./#progress');
  // The first round was given up after one puzzle, the second had just one.
  const rounds = ['first', 'second'].map((round, i): Result => {
    const puzzle = { id: `strategy-${i}`, rating: 1350, deviation: 80, area: 'strategy' as const };
    return { ...earlier[i]!, kind: 'mixed', round, puzzle, solved: round === 'second' };
  });
  await readIn(page, toFile(rounds));
  await expect(page.getByRole('status')).toHaveText('New results: 2');
  await openOutcome(page, { round: 'second', count: 1 });
  await showsOutcome(page, {
    title: '1 of 1 solved',
    Rating: '–',
    Tactics: '–',
    Calculation: '–',
    Endgame: '–',
    'Strategy (its own scale)': '1382 ± 451 +230',
  });
  await expect(page.getByText(meaning)).toBeHidden();
});

// A change is the difference between two numbers. Another program has found these ones, by a search
// for the most likely strength.
for (const { name, rounds, outcome } of [
  {
    name: 'from below 400 up to a number',
    rounds: [Array<number>(10).fill(-420), Array<number>(10).fill(700)],
    outcome: {
      title: '10 of 10 solved',
      Rating: '587 ± 165',
      Tactics: '560 ± 272',
      Calculation: '707 ± 281',
      Endgame: '644 ± 296',
      'Strategy (its own scale)': '–',
    },
  },
  {
    name: 'from a number down to below 400',
    rounds: [Array.from({ length: 20 }, (_, i) => (i % 2 ? -500 : 500)), Array(10).fill(-440)],
    outcome: {
      title: '0 of 10 solved',
      Rating: 'below 400',
      // Here, there is a number before and after.
      Tactics: '464 ± 221 −159',
      Calculation: 'below 400',
      Endgame: 'below 400',
      'Strategy (its own scale)': '–',
    },
  },
]) {
  test(`shows no change ${name}`, async ({ page }) => {
    const results = progressOf(...rounds);
    await page.goto('./#progress');
    await readIn(page, toFile(results));
    await expect(page.getByRole('status')).toHaveText(`New results: ${results.length}`);
    await openOutcome(page, { round: '1', count: 10 });
    await showsOutcome(page, outcome);
  });
}

test('counts what another window has added during the round, as after a restart', async ({
  page,
  context,
}) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await expect(page.getByRole('status')).toBeVisible();
  const other = await context.newPage();
  await other.goto('./#progress');
  await readIn(other, toFile(earlier));
  await expect(other.getByRole('status')).toHaveText('New results: 2');

  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await showsOutcome(page, oneMore);
  await page.reload();
  await showsOutcome(page, oneMore);
});

test('nothing of the round is missing after a restart, even if writing takes a while', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await expect(page.getByRole('status')).toBeVisible();
  const storage = await page.evaluateHandle(keepStorageBusy);
  await answer(page, () => true);
  const button = page.getByRole('button', { name: 'Outcome' });
  await button.click();
  // Whoever sees the outcome may leave. So it does not come before everything is written.
  const title = page.getByRole('heading', { level: 2 });
  await expect(title).toBeHidden();
  await expect(button).toBeVisible();
  await storage.evaluate(({ release }) => release());
  await expect(title).toHaveText('1 of 1 solved');
  await page.reload();
  await expect(title).toHaveText('1 of 1 solved');
});

test('whoever loads the page again after the last puzzle still gets the outcome', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await answer(page, () => true);
  await expect(page.getByRole('button', { name: 'Outcome' })).toBeVisible();
  await expect.poll(() => page.evaluate(countResults)).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
});

test('works without a place to keep results, and says so', async ({ page }) => {
  await page.addInitScript(blockStorage);
  const count = { measured: 1, strategy: 0 };
  await servePuzzles(page, count);
  await page.goto('./#mixed');
  const first = await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
  await expect(page.getByRole('definition').first()).toHaveText('1712 ± 695');
  await expect(page.getByRole('alert')).toHaveText('Not saved');

  // The next round goes on from there: new puzzles come first, and only then the old one again.
  count.measured = 3;
  await page.getByRole('button', { name: 'Another round' }).click();
  const played: string[] = [];
  for (const solved of [false, true, false]) {
    played.push(await answer(page, () => solved));
    await page.getByRole('button', { name: /Next puzzle|Outcome/ }).click();
  }
  expect(played.indexOf(first)).toBe(2);
  const outcome = {
    title: '1 of 3 solved',
    Rating: '1522 ± 397 −190',
    // It was solved the first time, and only that counts.
    Tactics: '1712 ± 695',
    Calculation: '1181 ± 642',
    Endgame: '1712 ± 695',
    'Strategy (its own scale)': '–',
  };
  await showsOutcome(page, outcome);
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await tab(page, 'Start').click();
  await expect(page.getByRole('link', { name: 'Sources' })).toBeVisible();
  await page.goBack();
  await showsOutcome(page, outcome);
});

test('where no room is left, every round still counts until the app starts again', async ({
  page,
}) => {
  await page.goto('./#progress');
  await readIn(page, toFile(earlier));
  await expect(page.getByRole('status')).toHaveText('New results: 2');
  const count = { measured: 1, strategy: 0 };
  await servePuzzles(page, count);
  await page.goto('./#mixed');
  const storage = await page.evaluateHandle(fillStorage);
  const first = await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await showsOutcome(page, oneMore);
  const warning = page.getByRole('alert');
  await expect(warning).toHaveText('Not saved');

  // The next round goes on from there, not from what is kept.
  count.measured = 2;
  await page.getByRole('button', { name: 'Another round' }).click();
  expect(await answer(page, () => false), 'a new puzzle comes first').not.toBe(first);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  const outcome = {
    title: '1 of 2 solved',
    Rating: '1412 ± 336 −110',
    // The puzzle that came again does not count.
    Tactics: '1790 ± 627',
    Calculation: '1084 ± 571 −97',
    Endgame: '–',
    'Strategy (its own scale)': '–',
  };
  await showsOutcome(page, outcome);
  await expect(warning).toHaveText('Not saved');

  // As soon as there is room, all of it is kept, and that changes nothing.
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await tab(page, 'Start').click();
  await expect(page.getByRole('link', { name: 'Sources' })).toBeVisible();
  await page.goBack();
  await showsOutcome(page, outcome);
  await expect(warning).toBeHidden();
  await page.reload();
  await showsOutcome(page, outcome);
});

test('a storage that fails halfway through a round never leads to half an outcome', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 2, strategy: 0 });
  await page.goto('./#mixed');
  await answer(page, () => true);
  await expect.poll(() => page.evaluate(countResults)).toBe(1);
  await page.evaluate(blockStorage);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await showsOutcome(page, {
    title: '2 of 2 solved',
    Rating: '1790 ± 627',
    Tactics: '1712 ± 695',
    Calculation: '1712 ± 695',
    Endgame: '–',
    'Strategy (its own scale)': '–',
  });
  await expect(page.getByRole('alert')).toHaveText('Not saved');

  // Now the storage is back, but only the first result is in it.
  await page.reload();
  await expect(page.getByRole('banner')).toContainText('1 of 10');
});

test('an empty board holds the place while the puzzles are loading', async ({ page }) => {
  await servePuzzles(page);
  await page.goto('./#mixed');
  await expect(page.getByRole('status')).toBeVisible();
  const board = new ScreenBoard(page);
  // In none of the puzzles, there is ever a piece on these squares.
  const spots = [await board.point('d4'), await board.point('e4')];
  const look = () => Promise.all(spots.map((spot) => brightness(page, spot)));
  const [dark, light] = await look();
  expect(light! - dark!).toBeGreaterThan(0.2);

  let load = () => {};
  const loading = new Promise<void>((done) => (load = done));
  await page.route(packs, async (route) => {
    await loading;
    await route.fallback();
  });
  await page.reload();
  await expect.poll(look).toEqual([dark, light]);
  await expect(page.getByRole('status')).toBeHidden();
  // Whoever leaves now does not get to see where the round would be.
  await tab(page, 'Start').click();
  load();
  await solvePuzzles(page);
  await expect(page.getByRole('status')).toHaveText(/^Find the best move/);
  await expect(page.getByRole('banner')).not.toContainText('of 10');
});

test('the first puzzle waits for one pack, and not for the others', async ({ page }) => {
  // Without chance, this round begins with tactics. Strategy has only one pack anyway.
  await page.addInitScript(() => (crypto.getRandomValues = (bytes) => bytes));
  let requests = 0;
  // Only the first one arrives. These are the packs that come with the app.
  await page.route(packs, (route) => (++requests === 1 ? route.continue() : undefined));
  await page.goto('./#mixed');
  await expect(page.getByRole('status')).toHaveText(/^Find the best move/);
  await expect(page.getByRole('banner')).toContainText('1 of 10');
});

test('without any puzzles there is no round, but another try', async ({ page }) => {
  await servePuzzles(page);
  let [offline, requests] = [true, 0];
  await page.route(packs, (route) => {
    requests++;
    return offline ? route.abort() : route.fallback();
  });
  await page.goto('./#mixed');
  await expect(page.getByRole('alert')).toHaveText('The puzzles could not be loaded');
  expect(requests).toBe(1);
  await expect(page.getByRole('banner')).not.toContainText('of 10');
  offline = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('banner')).toContainText('1 of 10');
});

test('whoever does not wait for the outcome is left alone on the next page', async ({ page }) => {
  await servePuzzles(page, { measured: 2, strategy: 0 });
  await page.goto('./#mixed');
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  const storage = await page.evaluateHandle(keepStorageBusy);
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await tab(page, 'Start').click();
  await expect(page.getByRole('link', { name: 'Sources' })).toBeVisible();
  await page.goto('./#mixed');
  await expect(page.getByRole('link', { name: 'Sources' })).toBeHidden();
  // So low that the page can be scrolled
  await page.setViewportSize({ width: 640, height: 320 });
  const scrolled = await page.evaluate(() => (scrollTo(0, 1000), scrollY));
  expect(scrolled).toBeGreaterThan(0);

  // The new round waits for the storage as well, and longer than the one before.
  await storage.evaluate(({ release }) => release());
  const header = page.getByRole('banner');
  await expect(header).toContainText('1 of 10');
  expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  // The browser remembers for a page which round is over. This one has only just begun.
  await page.reload();
  await expect(header).toContainText('1 of 10');
});

test('whoever leaves while the app looks for another puzzle is left alone as well', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  const searched = allPacksOpened(page);
  await page.goto('./#mixed');
  await currentPuzzle(page);
  let load = () => {};
  const loading = new Promise<void>((done) => (load = done));
  await page.route(packs, async (route) => {
    await loading;
    await route.fallback();
  });
  await answer(page, () => true);
  await tab(page, 'Start').click();
  // Whoever comes back before the app has changed the page has never left.
  const start = page.getByRole('link', { name: 'Sources' });
  await expect(start).toBeVisible();
  await page.goto('./#mixed');
  await expect(start).toBeHidden();

  // Only now the app learns that there was no other one, so the round before was over.
  load();
  await searched;
  const header = page.getByRole('banner');
  await expect(header).toContainText('1 of 10');
  await page.reload();
  await expect(header).toContainText('1 of 10');
});

test('the outcome starts at its top, however far down the button was', async ({ page }) => {
  // A phone held sideways, where the button is below the edge of the screen
  await page.setViewportSize({ width: 640, height: 360 });
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toBeInViewport({ ratio: 1 });
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    // German has the longer words.
    test.use({ viewport, locale: 'de-DE' });

    test('everything fits, with the puzzles that come with the app', async ({ page }) => {
      await page.goto('./#mixed');
      await expect(page.getByRole('status')).toHaveText(/^Finde den besten Zug/);
      await expect(page.getByText('1 von 10')).toBeInViewport({ ratio: 1 });
      await nothingOutside(page);
    });

    test('everything fits when the round is over', async ({ page }) => {
      await servePuzzles(page, { measured: 1, strategy: 0 });
      await page.goto('./#mixed');
      await answer(page, () => true);
      await page.getByRole('button', { name: 'Auswertung' }).click();
      await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 von 1 gelöst');
      await expect(page.getByRole('link', { name: 'Weiter' })).toBeInViewport({ ratio: 1 });
      await nothingOutside(page);
      await largeLettersFit(page);
    });
  });
}

test('with large letters, the outcome breaks none of its words apart', async ({ page }) => {
  await keep(page, playerAfter(12));
  await openOutcome(page, { round: '11', count: 10 });
  // German has the longer words.
  await page.getByRole('button', { name: 'Deutsch' }).click();
  const names = page.getByRole('term');
  await expect(names.last()).toHaveText('Strategie (eigene Skala)');
  for (const times of [1.5, 2]) {
    const shrinkAgain = await enlargeLetters(page, times);
    for (const width of [320, 360, 390]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await names.evaluateAll(brokenWords), `${width} pixels`).toEqual([]);
    }
    await shrinkAgain();
  }
  await largeLettersFit(page);
});

/** The words of these elements that do not stand on one line as a whole. */
function brokenWords(elements: Element[]): string[] {
  const range = document.createRange();
  return elements.flatMap(({ firstChild: text }) =>
    [...text!.textContent!.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
      range.setStart(text!, index);
      range.setEnd(text!, index + word.length);
      return range.getClientRects().length > 1 ? [word] : [];
    }),
  );
}

/** Two results from before: tactics solved, calculation not solved. */
const earlier = (['tactics', 'calculation'] as const).map((area, i): Result => ({
  version: 1,
  id: `earlier-${i}`,
  device: 'another one',
  time: Date.UTC(2026, 0, 1, 12, i),
  kind: 'test',
  round: 'the test',
  puzzle: { id: `earlier-${i}`, rating: 1400, deviation: 80, area },
  solved: area === 'tactics',
  duration: 5000,
}));

/** What is said about the rating, if there is one */
const meaning = 'Your true strength is very likely somewhere in the green strip.';

/** The outcome of a round after these two, with one puzzle on tactics that was solved. */
const oneMore = {
  title: '1 of 1 solved',
  Rating: '1522 ± 397 +101',
  Tactics: '1790 ± 627 +78',
  Calculation: '1181 ± 642',
  Endgame: '–',
  'Strategy (its own scale)': '–',
};
