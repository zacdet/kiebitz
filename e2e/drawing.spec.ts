import { expect, test } from '@playwright/test';
import { openBoard, START } from './support/board';

test('a right click sets a circle, the same again removes it', async ({ page }) => {
  const board = await openBoard(page);
  await board.click('e4', 'right');
  expect(await board.drawings()).toEqual(['e4']);
  await board.click('e4', 'right');
  expect(await board.drawings()).toEqual([]);
});

test('dragging with the right button draws an arrow, the same again removes it', async ({
  page,
}) => {
  const board = await openBoard(page);
  await board.drag('g1', 'f3', 'right');
  expect(await board.drawings()).toEqual(['g1f3']);
  await board.drag('g1', 'f3', 'right');
  expect(await board.drawings()).toEqual([]);
  await board.shows(START);
});

test('a left click clears everything drawn', async ({ page }) => {
  const board = await openBoard(page);
  await board.click('e4', 'right');
  await board.click('d5', 'right');
  await board.drag('b1', 'c3', 'right');
  expect(await board.drawings()).toEqual(['b1c3', 'd5', 'e4']);
  await board.click('a5');
  expect(await board.drawings()).toEqual([]);
});

test('drawings stay when the board is turned', async ({ page }) => {
  const board = await openBoard(page);
  await board.click('e4', 'right');
  await board.drag('g1', 'f3', 'right');
  await page.getByRole('button', { name: 'Flip board' }).click();
  board.bottom = 'black';
  expect(await board.drawings()).toEqual(['e4', 'g1f3']);
});
