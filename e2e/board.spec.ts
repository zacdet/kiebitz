import { expect, type Page, test } from '@playwright/test';
import { ScreenBoard, START } from './support/board';

async function openBoard(page: Page): Promise<ScreenBoard> {
  await page.goto('./');
  const board = new ScreenBoard(page);
  await board.shows(START);
  return board;
}

test('opens with a board in the start position', async ({ page }) => {
  await openBoard(page);
  await expect(page.getByRole('heading', { name: 'Freibauer' })).toBeVisible();
});

test('plays moves by dragging, White and Black in turn', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await board.drag('d2', 'd4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await board.drag('e7', 'e5');
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('plays moves by clicking a piece and one of the squares marked for it', async ({ page }) => {
  const board = await openBoard(page);
  await board.click('g1');
  expect(await board.marks('move-dest')).toEqual(['f3', 'h3']);
  await board.click('f3');
  await board.shows('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R');
  expect(await board.marks('move-dest')).toEqual([]);
});

test('a move against the rules springs back', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e5');
  await board.shows(START);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('marks the last move and the king in check', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.drag('d7', 'd5');
  expect(await board.marks('last-move')).toEqual(['d5', 'd7']);
  expect(await board.marks('check')).toEqual([]);
  await board.drag('f1', 'b5');
  expect(await board.marks('last-move')).toEqual(['b5', 'f1']);
  expect(await board.marks('check')).toEqual(['e8']);
});

test('goes through the line with the arrow keys', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.drag('e7', 'e5');
  await board.drag('g1', 'f3');
  const last = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R';
  await board.shows(last);

  await page.keyboard.press('ArrowLeft');
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
  expect(await board.marks('last-move')).toEqual(['e5', 'e7']);
  await page.keyboard.press('ArrowRight');
  await board.shows(last);
  await page.keyboard.press('ArrowUp');
  await board.shows(START);
  expect(await board.marks('last-move')).toEqual([]);
  await page.keyboard.press('ArrowDown');
  await board.shows(last);
});

test('goes through the line with buttons that rest where there is nothing more', async ({
  page,
}) => {
  const board = await openBoard(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Back')).toBeDisabled();
  await expect(button('Forward')).toBeDisabled();
  await board.drag('e2', 'e4');
  await board.drag('e7', 'e5');

  await button('Back').click();
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await button('Forward').click();
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
  await expect(button('Forward')).toBeDisabled();
  await button('To the start').click();
  await board.shows(START);
  await expect(button('To the start')).toBeDisabled();
  await button('To the end').click();
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
  await expect(button('To the end')).toBeDisabled();

  await page.keyboard.press('ArrowLeft');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('another move from an earlier position replaces the rest of the line', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.drag('e7', 'e5');
  await page.keyboard.press('ArrowUp');
  await board.shows(START);
  await board.drag('d2', 'd4');
  await page.keyboard.press('ArrowDown');
  await board.shows('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR');
});

test('turns the board and still plays from the other side', async ({ page }) => {
  const board = await openBoard(page);
  await page.getByRole('button', { name: 'Flip board' }).click();
  board.bottom = 'black';
  await board.shows(START);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await page.getByRole('button', { name: 'Flip board' }).click();
  board.bottom = 'white';
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});
