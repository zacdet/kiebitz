import { expect, test, type Page } from '@playwright/test';
import type { SquareName } from 'chessops/types';
import { parseSquare } from 'chessops/util';
import type { Mark } from '../src/board/marks';
import { ScreenBoard, START } from './support/board';

test('a locked board takes no moves, but drawings', async ({ page }) => {
  const board = await openSteeredBoard(page);
  await steer(page, { canMove: false });
  await board.click('e2');
  expect(await board.marks('move-dest')).toEqual([]);
  await board.drag('e2', 'e4');
  await board.shows(START);
  await board.click('g5', 'right');
  expect(await board.drawings()).toEqual(['g5']);

  await steer(page, { canMove: true });
  expect(await board.drawings()).toEqual(['g5']);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('marks of the program and drawings of the player leave each other alone', async ({ page }) => {
  const board = await openSteeredBoard(page);
  await board.click('a5', 'right');
  await steer(page, {
    marks: [
      { kind: 'arrow', from: square('g1'), to: square('f3') },
      { kind: 'circle', square: square('d4') },
      { kind: 'right', square: square('e4') },
      { kind: 'wrong', square: square('h7') },
    ],
  });
  expect(await board.drawings()).toEqual(['a5', 'd4', 'e4✓', 'g1f3', 'h7✗']);

  await board.click('b5');
  expect(await board.drawings()).toEqual(['d4', 'e4✓', 'g1f3', 'h7✗']);

  await steer(page, { marks: [] });
  expect(await board.drawings()).toEqual([]);
});

const square = (name: SquareName) => parseSquare(name);

/** Opens the page on which the tests take the part of the program. */
async function openSteeredBoard(page: Page): Promise<ScreenBoard> {
  await page.goto('./e2e/pages/board.html');
  const board = new ScreenBoard(page);
  await board.shows(START);
  return board;
}

async function steer(page: Page, program: { canMove?: boolean; marks?: Mark[] }): Promise<void> {
  await page.evaluate((changes) => {
    Object.assign((window as unknown as { program: object }).program, changes);
  }, program);
}
