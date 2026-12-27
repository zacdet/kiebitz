import { expect, test, type Page } from '@playwright/test';
import { countResults } from './support/progress';
import { answer, currentPuzzle, forTheTest, servePuzzles } from './support/round';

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
  await shows(page, outcome);
  await page.reload();
  await shows(page, outcome);

  await page.getByRole('button', { name: 'Another round' }).click();
  await expect(header).toContainText('1 of 10');
});

/** From easy to hard, so that the next one depends on everything the player has done or said. */
const spread = (index: number) => 900 + 50 * index;

/** Solves these puzzles or fails, and goes on to the next one every time. */
async function play(page: Page, ...solved: boolean[]): Promise<void> {
  for (const right of solved) {
    await answer(page, () => right);
    await page.getByRole('button', { name: 'Next puzzle' }).click();
  }
}

test('a test that is interrupted goes on with the same puzzle, and asks nothing again', async ({
  page,
}) => {
  await servePuzzles(page, forTheTest, spread);
  await page.goto('./');
  await page.getByRole('button', { name: 'I play in a club' }).click();
  await play(page, true, false, true, false, false);
  const header = page.getByRole('banner');
  await expect(header).toContainText('6 of 20');
  const sixth = await currentPuzzle(page);

  await page.reload();
  await expect(header).toContainText('6 of 20');
  expect(await currentPuzzle(page)).toBe(sixth);
  // Whoever leaves the test comes back to it as well.
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByRole('link', { name: 'Mixed round' })).toBeVisible();
  await page.goBack();
  await expect(header).toContainText('6 of 20');
  expect(await answer(page, () => true)).toBe(sixth);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(header).toContainText('7 of 20');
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
  await page.goBack();
  await expect(question(page)).toBeVisible();

  await page.getByRole('link', { name: 'Skip the test' }).click();
  await answer(page, () => true);
  await expect.poll(() => page.evaluate(countResults)).toBe(1);
  await page.goBack();
  await expect(page.getByRole('link', { name: 'Mixed round' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Mixed round' })).toBeVisible();
  await expect(question(page)).toBeHidden();
});

test('a test that was skipped halfway can be finished later', async ({ page }) => {
  test.setTimeout(60_000);
  await servePuzzles(page, forTheTest);
  await page.goto('./');
  await page.getByRole('button', { name: 'I don’t know' }).click();
  await play(page, true, false, true);
  const header = page.getByRole('banner');
  await expect(header).toContainText('4 of 20');
  await page.getByRole('link', { name: 'Skip the test' }).click();
  await expect(header).toContainText('1 of 10');
  await answer(page, () => true);
  await expect.poll(() => page.evaluate(countResults)).toBe(4);
  await page.goto('./#practice');
  await expect(page.getByText('Go on with puzzle 4 of 20')).toBeVisible();
  await page.getByRole('link', { name: 'Go on', exact: true }).click();
  await expect(header).toContainText('4 of 20');
  await play(page, true);

  // From now on, the test is the last thing the player has done. So it comes first again.
  await page.goto('./');
  await expect(header).toContainText('5 of 20');
  await play(page, ...Array.from({ length: 15 }, () => true));
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Outcome' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('19 of 20 solved');
  await page.goto('./#practice');
  await expect(page.getByRole('heading', { name: 'Your mistakes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Placement test' })).toBeHidden();
});

test('whoever has never taken the test can do so later', async ({ page }) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./#practice');
  await expect(page.getByRole('heading', { name: 'Placement test' })).toBeVisible();
  await page.getByRole('link', { name: 'Begin' }).click();
  await expect(question(page)).toBeVisible();
});

/** Checks the title and everything the page says about the player. */
async function shows(page: Page, { title, ...ratings }: Record<string, string>): Promise<void> {
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(title!);
  await expect(page.getByRole('term')).toHaveText(Object.keys(ratings));
  await expect(page.getByRole('definition')).toHaveText(Object.values(ratings));
}
