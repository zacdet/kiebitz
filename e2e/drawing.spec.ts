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
  await board.flip();
  expect(await board.drawings()).toEqual(['e4', 'g1f3']);
});

// Each layer is as large as the board, and the browser keeps a picture of every one it shows.
test('a layer for drawings is only shown while something is on it', async ({ page }) => {
  const board = await openBoard(page);
  const layers = page.locator('cg-container > svg, cg-auto-pieces');
  await expect(layers).toHaveCount(5);
  const shown = layers.filter({ visible: true });
  await expect(shown).toHaveCount(0);

  await board.grab('g1', 'f3', 'right');
  await expect(shown).toHaveCount(1);
  await page.mouse.up({ button: 'right' });
  await expect(shown).toHaveCount(1);
  expect(await board.drawings()).toEqual(['g1f3']);

  await board.drag('g1', 'f3', 'right');
  await expect(shown).toHaveCount(0);
});
