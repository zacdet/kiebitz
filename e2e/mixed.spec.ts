import { expect, test, type Page } from '@playwright/test';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { ScreenBoard } from './support/board';
import { brightness } from './support/colours';
import { blockStorage, keepStorageBusy, readIn } from './support/progress';
import { answer, isStrategy, servePuzzles } from './support/round';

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
    played.push(id);
    await page.getByRole('button', { name: place < 10 ? 'Next puzzle' : 'Result' }).click();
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
    await page.getByRole('button', { name: /Next puzzle|Result/ }).click();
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

test('nothing of the round is missing after a restart, even if writing takes a while', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await expect(page.getByRole('status')).toBeVisible();
  await page.evaluate(keepStorageBusy, 1000);
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Result' }).click();
  const title = page.getByRole('heading', { level: 2 });
  await expect(title).toHaveText('1 of 1 solved');
  await page.reload();
  await expect(title).toHaveText('1 of 1 solved');
});

test('works without a place to keep results, and says so', async ({ page }) => {
  await page.addInitScript(blockStorage);
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#mixed');
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Result' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
  await expect(page.getByRole('definition').first()).toHaveText('1712 ± 695');
  await expect(page.getByRole('alert')).toHaveText('Not saved');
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
  await page.route('**/strategy-*.json', async (route) => {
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
      await fits(page);
    });

    test('everything fits when the round is over', async ({ page }) => {
      await servePuzzles(page, { measured: 1, strategy: 0 });
      await page.goto('./#mixed');
      await answer(page, () => true);
      await page.getByRole('button', { name: 'Ergebnis' }).click();
      await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 von 1 gelöst');
      await expect(page.getByRole('button', { name: 'Noch eine Runde' })).toBeInViewport({
        ratio: 1,
      });
      await fits(page);
    });
  });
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

/** Checks the title and everything the page says about the player. */
async function shows(page: Page, { title, ...ratings }: Record<string, string>): Promise<void> {
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(title!);
  await expect(page.getByRole('term')).toHaveText(Object.keys(ratings));
  await expect(page.getByRole('definition')).toHaveText(Object.values(ratings));
}

/** Checks that nobody has to scroll. */
async function fits(page: Page): Promise<void> {
  const outside = await page.evaluate(() => {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    return [scrollWidth - clientWidth, scrollHeight - clientHeight];
  });
  expect(outside).toEqual([0, 0]);
}
