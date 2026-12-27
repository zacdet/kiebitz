import { expect, test, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { ScreenBoard } from './support/board';
import { brightness } from './support/colours';
import { packs } from './support/packs';
import {
  blockStorage,
  countResults,
  fillStorage,
  keepStorageBusy,
  readIn,
} from './support/progress';
import { answer, isStrategy, servePuzzles } from './support/round';
import { largeLettersFit, nothingOutside } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

test('a whole round, and after a restart the rating is still the same', async ({ page }) => {
  // Ten puzzles take a while.
  test.slow();
  await servePuzzles(page);
  await page.goto('./');
  await page.getByRole('link', { name: 'Mixed round' }).click();
  const header = page.getByRole('banner');
  const played: string[] = [];
  for (let place = 1; place <= 10; place++) {
    await expect(header).toContainText(`${place} of 10`);
    const id = await answer(page, (id) => {
      const before = played.filter((other) => isStrategy(other) === isStrategy(id)).length;
      // Two of the eight that measure go wrong, and one of the two on strategy.
      return before >= (isStrategy(id) ? 1 : 2);
    });
    if (isStrategy(id)) {
      // The app names the theme, but claims nothing about the solution.
      await page.clock.fastForward(1000);
      await expect(page.getByText('Theme: Gaining space')).toBeVisible();
      await expect(page.getByRole('status')).toHaveText(/^(Solved|Not solved)$/);
    }
    played.push(id);
    await page.getByRole('button', { name: place < 10 ? 'Next puzzle' : 'Outcome' }).click();
  }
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
  await shows(page, outcome);
  await expect(page.getByText(meaning)).toBeVisible();
  await expect(header).not.toContainText('of 10');
  await page.reload();
  await shows(page, outcome);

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
  await shows(page, {
    title: '2 of 3 solved',
    Rating: '1477 ± 310 +56',
    Tactics: '1421 ± 450 −291',
    Calculation: '1421 ± 450 +240',
    // Nothing was known before, so nothing has changed.
    Endgame: '1712 ± 695',
    'Strategy (its own scale)': '–',
  });

  // The pawn stands at the rating, on a rank from 600 to 2200.
  const rank = (await page.getByRole('main').boundingBox())!;
  const pawn = (await page.locator('piece.pawn').boundingBox())!;
  const place = (pawn.x + pawn.width / 2 - rank.x) / rank.width;
  expect(Math.abs(600 + 1600 * place - 1477)).toBeLessThan(5);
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
  await page.goto('./#mixed');
  // This is how the page remembers which round is over.
  await page.evaluate(() => history.replaceState({ round: 'second', count: 1 }, ''));
  await page.reload();
  await shows(page, {
    title: '1 of 1 solved',
    Rating: '–',
    Tactics: '–',
    Calculation: '–',
    Endgame: '–',
    'Strategy (its own scale)': '1382 ± 451 +230',
  });
  await expect(page.getByText(meaning)).toBeHidden();
});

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
  await shows(page, oneMore);
  await page.reload();
  await shows(page, oneMore);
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
  await page.goto('./');
  await page.getByRole('link', { name: 'Mixed round' }).click();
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
  await shows(page, outcome);
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByRole('link', { name: 'Mixed round' })).toBeVisible();
  await page.goBack();
  await shows(page, outcome);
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
  await shows(page, oneMore);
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
  await shows(page, outcome);
  await expect(warning).toHaveText('Not saved');

  // As soon as there is room, all of it is kept, and that changes nothing.
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByRole('link', { name: 'Mixed round' })).toBeVisible();
  await page.goBack();
  await shows(page, outcome);
  await expect(warning).toBeHidden();
  await page.reload();
  await shows(page, outcome);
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
  await shows(page, {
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
  await page.getByRole('link', { name: 'Freibauer' }).click();
  load();
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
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
  await page.goto('./');
  await page.getByRole('link', { name: 'Mixed round' }).click();
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  const storage = await page.evaluateHandle(keepStorageBusy);
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Mixed round' }).click();
  await expect(page.getByRole('link', { name: 'Solve a puzzle' })).toBeHidden();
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

// What is where the button was depends on the window: a number, the link, or nothing at all.
for (const { width, height, keeps } of [
  { width: 1280, height: 500, keeps: true },
  { width: 1280, height: 500, keeps: false },
  { width: 360, height: 640, keeps: true },
  { width: 360, height: 640, keeps: false },
]) {
  const screen = `${width} x ${height} pixels${keeps ? '' : ', without a place to keep results'}`;
  test.describe(`on a screen of ${screen}`, () => {
    test.use({ viewport: { width, height }, locale: 'de-DE' });

    test('a double click on the button for the outcome does nothing there', async ({ page }) => {
      if (!keeps) await page.addInitScript(blockStorage);
      await servePuzzles(page);
      await page.goto('./#mixed');
      // Only a whole round is sure to have a puzzle on strategy, and so a number in every row.
      for (let place = 1; place <= 10; place++) {
        await answer(page, () => true);
        await page.getByRole('button', { name: /^(Nächste Aufgabe|Auswertung)$/ }).click();
      }
      const title = page.getByRole('heading', { level: 2 });
      await expect(title).toHaveText('10 von 10 gelöst');
      const clickAgain = async () => {
        await page.mouse.down({ clickCount: 2 });
        await page.mouse.up({ clickCount: 2 });
        expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
        expect(await page.evaluate(() => location.hash)).toBe('#mixed');
      };
      // The mouse is still where the button was.
      await clickAgain();
      const number = page.getByRole('definition').filter({ hasText: '±' }).last();
      await number.hover({ position: onFirstDigit });
      await clickAgain();
      const link = page.getByRole('link', { name: 'Profil' });
      await link.hover();
      await clickAgain();
      // A new click does something.
      await link.click();
      await expect(title).toHaveText('Profil');
    });
  });
}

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
      await expect(page.getByRole('button', { name: 'Noch eine Runde' })).toBeInViewport({
        ratio: 1,
      });
      await nothingOutside(page);
      await largeLettersFit(page);
    });
  });
}

/** Where a number begins, inside of its box */
const onFirstDigit = { x: 5, y: 10 };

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

/** Checks the title and everything the page says about the player. */
async function shows(page: Page, { title, ...ratings }: Record<string, string>): Promise<void> {
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(title!);
  await expect(page.getByRole('term')).toHaveText(Object.keys(ratings));
  await expect(page.getByRole('definition')).toHaveText(Object.values(ratings));
}
