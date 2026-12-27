import { expect, test } from '@playwright/test';
import { openBoard } from './support/board';

test('the start page leads to the sources, and their page leads back', async ({ page }) => {
  // So low that the link lies outside, and opening the sources starts from the lower end.
  await page.setViewportSize({ width: 1000, height: 300 });
  await openBoard(page);
  await page.getByRole('link', { name: 'Sources' }).click();
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeInViewport();
  const works = page.getByRole('definition');
  await expect(works.filter({ hasText: 'Lichess puzzle database' })).toContainText('CC0-1.0');
  await expect(works.filter({ hasText: 'chess-position-analysis-results' })).toContainText(
    'neilgd, Liwia Jarocka, Michalina Rudzińska, Margarita Voyska, Vlad Ghita, Fiddler, MIT',
  );
  await expect(works.filter({ hasText: 'Made for this app' })).toBeVisible();
  await expect(works.filter({ hasText: 'chessground' })).toContainText('GPL-3.0-or-later');
  await expect(works.filter({ hasText: 'The Woodpecker Method' })).toContainText('Axel Smith');
  await expect(works.filter({ hasText: 'stockfish' })).toContainText(
    'GPL-3.0 One file was changed. How, it says at its beginning',
  );
  await expect(works.filter({ hasText: 'nn-61e7af4bb97d' })).toContainText('sscg13), CC0-1.0');

  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByRole('link', { name: 'Solve a puzzle' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible();
});
