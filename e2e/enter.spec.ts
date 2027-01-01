import { expect, test, type Page } from '@playwright/test';
import { ScreenBoard } from './support/board';
import { blockEngine } from './support/engine';
import { servePacks } from './support/packs';
import { openPuzzle, reveal } from './support/puzzle';
import { answer, currentPuzzle, servePuzzles } from './support/round';
import { tabKey } from './support/window';

// Enter does what the button in colour does, on the way from one puzzle to the next. How it goes
// about that in general, `parts.spec.ts` looks at.

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });

/** Keeps the key down for a while. */
async function holdEnter(page: Page): Promise<void> {
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
}

test('Enter goes on to the next puzzle once it is time, and only to that one', async ({ page }) => {
  const board = await openPuzzle(page, 'fork', 'twoMates', 'endgame');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await holdEnter(page);
  await expect(status(page)).toHaveText('Find the best move for Black');
  await board.drag('f4', 'h5');
  await expect(status(page)).toHaveText('Not solved');
  await holdEnter(page);
  await expect(status(page)).toHaveText('Find the best move for White');
  board.bottom = 'white';
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
});

test('whoever has chosen the button itself and holds the key down skips nothing either', async ({
  browserName,
  page,
}) => {
  const board = await openPuzzle(page, 'fork', 'twoMates', 'endgame');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await board.drag('f4', 'h5');
  await button(page, 'Show solution').focus();
  await page.keyboard.press(tabKey(browserName));
  await expect(button(page, 'Next puzzle')).toBeFocused();
  await holdEnter(page);
  board.bottom = 'white';
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
});

test('after a click with the mouse on anything else, Enter still goes on', async ({ page }) => {
  const board = await openPuzzle(page, 'fork', 'twoMates');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await board.drag('f4', 'h5');
  await reveal(page);
  await expect(status(page)).toHaveText(/^Solution/);
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText('Find the best move for White');
});

test('Enter leaves the example once that is over, and gets to the outcome', async ({ page }) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#practice/noHint');
  await expect(button(page, 'Skip')).toBeVisible();
  const first = await status(page).innerText();
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText(first);
  await page.clock.runFor('01:00');
  await expect(button(page, 'Your turn')).toBeVisible();
  await holdEnter(page);
  await expect(status(page)).toHaveText('Find the best move for White');
  await answer(page, () => true);
  await expect(button(page, 'Outcome')).toBeVisible();
  await holdEnter(page);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
});

test.describe('while the board asks what a pawn becomes', () => {
  const before = '6k1/P4pp1/7p/8/8/8/5PPP/6K1';

  test.beforeEach(async ({ page }) => {
    await servePacks(page, () =>
      ['promotion', 'another'].map((id, i) => ({
        id,
        fen: '6k1/P4ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
        moves: 'h7h6 a7a8q',
        rating: 1400 + i,
        deviation: 80,
        themes: 'promotion mate short',
        area: 'calculation',
      })),
    );
    await blockEngine(page);
    await page.clock.install();
  });

  test('Enter skips nothing', async ({ page }) => {
    await page.goto('./#puzzle');
    const board = new ScreenBoard(page);
    await board.shows(before);
    await board.drag('g1', 'f1');
    await expect(status(page)).toHaveText('Find a better move');
    await board.shows(before);
    await board.drag('a7', 'a8');
    await expect(button(page, 'Queen')).toBeVisible();
    await holdEnter(page);
    await expect(button(page, 'Queen')).toBeVisible();
    await expect(status(page)).toHaveText('Find a better move');
    await page.keyboard.press('Escape');
    await expect(button(page, 'Queen')).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText('Find the best move for White');
  });

  test('Enter leaves an example in front of it all the same', async ({ page }) => {
    await page.goto('./#practice/noHint');
    await button(page, 'Skip').click();
    const board = new ScreenBoard(page);
    await board.shows(before);
    await board.drag('a7', 'a8');
    await expect(button(page, 'Queen')).toBeVisible();
    await button(page, 'Example').click();
    await page.clock.runFor('01:00');
    await expect(button(page, 'Your turn')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText('Find the best move for White');
    await expect(button(page, 'Queen')).toBeVisible();
  });
});

test('on the first puzzle of a round, nothing but a move counts', async ({ page }) => {
  await servePuzzles(page);
  await page.goto('./#mixed');
  const id = await currentPuzzle(page);
  await holdEnter(page);
  expect(await currentPuzzle(page)).toBe(id);
});

// The page before has no button in colour, and the next one saves a file with it.
test('Enter several times in a row leads to the next page, and does nothing there', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('./#profile');
  const link = page.getByRole('link', { name: 'Back up or read in your progress' });
  await link.focus();
  // However slow the machine is, all keys come in a row.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('Enter');
  const save = button(page, 'Save as a file');
  // A file would only come a moment later, when this test may be over.
  await save.evaluate((it) =>
    it.addEventListener('click', () => it.setAttribute('title', 'clicked')),
  );
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(save).not.toHaveAttribute('title');
  await page.clock.runFor(1000);
  await page.keyboard.press('Enter');
  await expect(save).toHaveAttribute('title');
});
