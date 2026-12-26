import { expect, test } from '@playwright/test';
import { openPuzzle } from './support/puzzle';

test('the solution stops where the board shows why it works', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  const gain = page.getByText('Solution: This wins material');
  const reason = page.getByText('Fork: Your knight attacks king and queen at once.');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await board.drag('f4', 'h5');
  await expect(page.getByRole('status')).toHaveText('Not solved');
  await expect(gain).toBeHidden();

  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1');
  // By now it would have gone on from any other position.
  await page.clock.runFor(1300);
  expect(await board.drawings()).toEqual(['e2g1', 'e2g3', 'g3']);
  await expect(gain).toBeVisible();
  await expect(reason).toBeVisible();

  await page.clock.runFor('01:00');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2');
  expect(await board.drawings()).toEqual([]);
  await expect(reason).toBeVisible();

  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(reason).toBeHidden();
});

test('what the board cannot prove only has a name', async ({ page }) => {
  const board = await openPuzzle(page, 'deflection');
  await board.shows('8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/r4B2');
  await board.drag('a1', 'f1');
  await board.shows('8/5ppk/5n1p/3P4/4P3/3q1PP1/2R3KP/5Q2');
  await board.drag('d3', 'c2');
  await expect(page.getByRole('status')).toHaveText('Solved');

  for (const [pieces, arrow] of [
    ['8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/r4B2', 'a1f1'],
    ['8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/5r2', 'f2f1'],
    ['8/5ppk/5n1p/3P4/4P3/3q1PP1/2R3KP/5Q2', 'd3c2'],
  ] as const) {
    await board.shows(pieces);
    expect(await board.drawings()).toEqual([arrow]);
  }
  await expect(page.getByText('Solution: This wins material')).toBeVisible();
  await expect(page.getByText('Theme: Deflection')).toBeVisible();
});
