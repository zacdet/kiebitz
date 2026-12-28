import { expect, test } from '@playwright/test';
import { ScreenBoard } from './support/board';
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

// After a wrong move the player searches on. `attempt.search.test.ts` goes through everything they
// can do then. Here it is about what they see of it.

/** The fork. The opponent has already made the first move. */
const beforeKnight = '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1';
const reasonOfFork = 'Fork: Your knight attacks the king and the queen.';

for (const address of ['#practice/noHint', '#mixed', '#puzzle'] as const) {
  test(`after a wrong move, the solution does not come by itself: ${address}`, async ({ page }) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, address);
    await replaceEngine(page, ...afterRook);
    const status = page.getByRole('status');
    const id = await answer(page, () => false);
    await expect(status).toHaveText('Just a missed chance');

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
  const id = await answer(page, () => false);
  const status = page.getByRole('status');
  await expect(status).toHaveText('Not solved');
  await stopAfterWrongMove(page);
  await expect(status).toHaveText('Find a better move');

  await page.clock.runFor('00:10');
  await page.clock.resume();
  const board = new ScreenBoard(page);
  await board.shows(positionOf(id));
  expect(await board.drawings()).toEqual([]);
  await expect(page.getByText('Theme: ')).toBeHidden();
  expect(page.workers()).toEqual([]);
  await reveal(page);
  await expect(page.getByText('Theme: King safety')).toBeVisible();
});

test('the player looks at the own move again, takes a hint and finds the better one', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  const afterPawn = 'score cp 800 nodes 1 pv g1g2 e8f8 d1d4';
  await replaceEngine(page, ...afterKnight, afterPawn, afterPawn);
  const status = page.getByRole('status');
  const button = (name: string) => page.getByRole('button', { name });
  await board.shows(beforeKnight);
  await expect(button('Hint')).toBeHidden();
  await board.drag('f4', 'h5');
  await expect(status).toHaveText('Just a missed chance');
  await page.clock.runFor(6000);
  await board.shows(beforeKnight);

  // Another wrong move gets its reply as well.
  await board.drag('f4', 'g2');
  await expect(page.getByText('The opponent’s reply')).toBeVisible();
  await expect(status).toHaveText('This costs material');
  await page.clock.runFor(6000);
  await board.shows(beforeKnight);

  // The second click of a double click does nothing.
  await button('Your move').dblclick();
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/5Pn1/3R1RK1');
  expect(await board.drawings()).toEqual(['g2✗']);
  await expect(button('Your move')).toBeDisabled();
  await expect(status).toHaveText('This costs material');
  await button('Hint').click();
  await board.shows(beforeKnight);
  expect(await board.drawings()).toEqual(['f4']);
  await expect(button('Hint')).toBeDisabled();

  await board.drag('f4', 'e2');
  await expect(status).toHaveText('Found');
  await expect(page.getByText(reasonOfFork)).toBeVisible();
  expect(await board.drawings()).toEqual(['e2g1', 'e2g3', 'e2✓', 'g3']);
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2');
  await expect(status).toHaveText('Find the best move for Black');
  await board.drag('e2', 'g3');
  await expect(status).toHaveText('Found');

  // Now all of the solution plays. It has long been settled that the puzzle is not solved.
  await expect(status).toHaveText('Solution: This wins material');
  await board.shows(beforeKnight);
  await expect(page.getByText(reasonOfFork)).toBeVisible();
  expect(await page.evaluate(countResults)).toBe(1);
});

test('whoever asks for the solution at once still reads the reason', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  const [reply, start, secondLook] = afterKnight;
  const told = await replaceEngine(page, later(reply!), start!, later(secondLook!));
  const status = page.getByRole('status');
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await page.getByRole('button', { name: 'Show solution' }).dblclick();
  // From now on the clock stands still, so that slow computers do not take too long.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  for (const search of ['go nodes 1000000', 'go nodes 2000000']) {
    await expect.poll(told).toContain(search);
    await board.shows(beforeKnight);
    await expect(status).toHaveText('The solution is on its way');
    await page.clock.runFor(1500);
    await tellLater(page);
  }
  await expect(status).toHaveText('Solution: This wins material');
  await expect(page.getByText(reasonOfFork)).toBeVisible();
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
    await expect(status).toHaveText('Nur eine Chance verpasst');
    for (const name of ['Dein Zug', 'Tipp', 'Lösung zeigen']) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    }
    const board = new ScreenBoard(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(status).toHaveText('Lösung: Matt');
    await board.shows(positionOf(id));
    expect(await board.drawings()).toEqual(['a1a8']);
  });
});
