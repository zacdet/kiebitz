import { expect, test, type Page } from '@playwright/test';
import { ScreenBoard } from './support/board';
import { contrast } from './support/colours';
import { skipDemo } from './support/demo';
import { later, replaceEngine, tellLater } from './support/engine';
import { countResults } from './support/progress';
import { afterKnight, openPuzzle, reveal, stopAfterWrongMove } from './support/puzzle';
import {
  afterRook,
  answer,
  forTheTest,
  openFirstPuzzle,
  positionOf,
  servePuzzles,
} from './support/round';
import { nothingOutside } from './support/window';

// After a wrong move the player searches on. `attempt.search.test.ts` goes through everything they
// can do then. Here it is about what they see of it.

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

/** The fork: before it, and after everything that belongs to it. */
const beforeKnight = '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1';
const queenTaken = '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2';
const reasonOfFork = 'Fork: Your knight attacks the king and the queen.';

/** Turns the clock forward until the app says this. All the pauses together would take too long. */
const says = (page: Page, text: string) =>
  new ScreenBoard(page).watchUntil(
    async () => (await page.getByRole('status').textContent()) === text,
  );

for (const address of ['#practice/noHint', '#mixed', '#puzzle'] as const) {
  test(`after a wrong move, the solution does not come by itself: ${address}`, async ({ page }) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
    await replaceEngine(page, ...afterRook);
    const status = page.getByRole('status');
    const id = await answer(page, () => false);
    await says(page, 'Just a missed chance');

    await page.clock.runFor('00:10');
    const board = new ScreenBoard(page);
    await board.shows(positionOf(id));
    expect(await board.drawings()).toEqual([]);
    await expect(status).toHaveText('Find a better move');
    await reveal(page);
    await expect(status).toHaveText('Solution: Mate');
  });
}

test('on strategy the board goes back at once, and nobody asks the engine', async ({ page }) => {
  await servePuzzles(page, { measured: 0, strategy: 1 });
  await page.goto('./#practice/kingSafety');
  await skipDemo(page);
  const told = await replaceEngine(page);
  const id = await answer(page, () => false);
  await stopAfterWrongMove(page);
  const status = page.getByRole('status');
  await expect(status).toHaveText('Find a better move');

  await page.clock.runFor('00:10');
  await page.clock.resume();
  const board = new ScreenBoard(page);
  await board.shows(positionOf(id));
  expect(await board.drawings()).toEqual([]);
  await expect(page.getByText('Theme: ')).toBeHidden();
  expect(await told()).toEqual([]);
  await reveal(page);
  await expect(page.getByText('Theme: King safety')).toBeVisible();
});

test('the player looks at the own move again, takes a hint and finds the better one', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  // The knight takes a pawn, and the king takes the knight.
  const afterPawn = 'score cp 800 nodes 1 pv g1g2 e8f8 d1d4 f8e8 d4d1';
  await replaceEngine(page, ...afterKnight, afterPawn, afterPawn);
  const status = page.getByRole('status');
  const button = (name: string) => page.getByRole('button', { name });
  await board.shows(beforeKnight);
  await expect(button('Hint')).toBeHidden();
  await board.drag('f4', 'h5');
  await says(page, 'Just a missed chance');
  await says(page, 'Find a better move');
  await board.shows(beforeKnight);

  // Another wrong move gets a reply of its own.
  await board.drag('f4', 'g2');
  await says(page, 'This costs material');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/5PK1/3R1R2');
  await says(page, 'Find a better move');

  // It comes back as often as they like. The second click of a double click does nothing. While the
  // clock stands still, the move stays on the board.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await button('Your move').dblclick();
  await expect(button('Your move')).toBeDisabled();
  await page.clock.resume();
  await says(page, 'This costs material');
  await expect(button('Your move')).toBeEnabled();
  await button('Hint').click();
  await board.shows(beforeKnight);
  expect(await board.drawings()).toEqual(['f4']);
  await expect(button('Hint')).toBeDisabled();

  await board.drag('f4', 'e2');
  await expect(status).toHaveText('Found');
  await expect(page.getByText(reasonOfFork)).toBeVisible();
  expect(await board.drawings()).toEqual(['e2g1', 'e2g3', 'e2✓', 'g3']);
  await says(page, 'Find the best move for Black');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2');
  await board.drag('e2', 'g3');

  // Now all of the solution plays. It has long been settled that the puzzle is not solved.
  await says(page, 'Solution: This wins material');
  await board.shows(beforeKnight);
  await expect(page.getByText(reasonOfFork)).toBeVisible();
  await board.watchUntil((seen) => seen.at(-1) === queenTaken);
  expect(await page.evaluate(countResults)).toBe(1);
});

test('whoever asks for the solution at once still reads the reason', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  const [reply, start, secondLook] = afterKnight;
  const told = await replaceEngine(page, later(reply!), start!, later(secondLook!));
  const status = page.getByRole('status');
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await reveal(page);
  // From now on the clock stands still, so that slow computers do not take too long.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  for (const search of ['go nodes 1000000', 'go nodes 2000000']) {
    await expect.poll(told).toContain(search);
    await page.clock.runFor(2000);
    await board.shows(beforeKnight);
    await expect(status).toHaveText('The solution is on its way');
    await expect(page.getByText(reasonOfFork)).toBeHidden();
    await tellLater(page);
  }
  await expect(status).toHaveText('Solution: This wins material');
  await expect(page.getByText(reasonOfFork)).toBeVisible();
});

test('whoever finds the better move at once waits for the reason, and knows that', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  const [reply, start, secondLook] = afterKnight;
  const told = await replaceEngine(page, reply!, start!, later(secondLook!));
  const status = page.getByRole('status');
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await page.getByRole('button', { name: 'Hint' }).click();
  await board.shows(beforeKnight);
  await board.drag('f4', 'e2');
  await expect(status).toHaveText('Found');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await expect.poll(told).toContain('go nodes 2000000');
  await page.clock.runFor(2000);
  await expect(page.getByText('Checking the reason')).toBeVisible();
  await expect(status).toHaveText('Found');
  await tellLater(page);
  await expect(page.getByText(reasonOfFork)).toBeVisible();
  await expect(page.getByText('Checking the reason')).toBeHidden();
});

test('with the keyboard, the buttons come in the order they stand in, and keep the focus', async ({
  browserName,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const board = await openPuzzle(page, 'fork');
  const button = (name: string) => page.getByRole('button', { name });
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await says(page, 'Find a better move');
  await button('Your move').focus();
  // Only on a Mac, WebKit passes over the buttons without this other key.
  const isOnMac = process.platform === 'darwin';
  const tab = browserName === 'webkit' && isOnMac ? 'Alt+Tab' : 'Tab';
  for (const name of ['Hint', 'Show solution', 'Next puzzle', 'To the start']) {
    await page.keyboard.press(tab);
    await expect(button(name)).toBeFocused();
  }
  // Each of them turns pale once it has been pressed. While the clock stands still, it stays so.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  for (const name of ['Your move', 'Hint', 'Show solution']) {
    await button(name).press('Enter');
    await expect(button(name)).toBeDisabled();
    await expect(button(name)).toBeFocused();
    const { x, y } = (await button(name).boundingBox())!;
    const ring = { x: x - 2, y: y + 20, width: 6, height: 6 };
    expect.soft(await contrast(page, ring), name).toBeGreaterThan(3);
  }
});

test('in a low window, nobody has to scroll to what they can ask for', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await says(page, 'Find a better move');
  // The board never gets smaller than on the smallest phone. Up to there it makes room.
  for (const [width, height] of [
    [1280, 599],
    [1280, 564],
    [375, 564],
    [320, 564],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(() => nothingOutside(page), `${width} x ${height} pixels`).toPass({
      timeout: 2_000,
    });
  }
});

test.describe('in the placement test', () => {
  test.use({ locale: 'de-DE' });

  test('there is nothing to ask for, and the way forward still leads into the solution', async ({
    page,
  }) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, '#test');
    await replaceEngine(page, ...afterRook);
    const status = page.getByRole('status');
    const id = await answer(page, () => false);
    await says(page, 'Nur eine Chance verpasst');
    for (const name of ['Dein Zug', 'Tipp', 'Lösung zeigen']) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    const board = new ScreenBoard(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(status).toHaveText('Lösung: Matt');
    await board.shows(positionOf(id));
    expect(await board.drawings()).toEqual(['a1a8', 'g8']);
  });
});
