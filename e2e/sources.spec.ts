import { expect, test } from '@playwright/test';
import { suggestsSomething } from './support/home';
import { tab } from './support/tabs';
import { builtFrom } from './support/website';

test('the start page leads to the sources, and their page leads back', async ({ page }) => {
  // So low that the link lies outside, and opening the sources starts from the lower end.
  await page.setViewportSize({ width: 1000, height: 300 });
  await page.goto('./#start');
  await suggestsSomething(page);
  await page.getByRole('link', { name: 'Sources' }).click();
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeInViewport();
  const works = page.getByRole('definition');
  // Both are there once more, because positions from them have taught or test the net.
  const database = works.filter({ hasText: 'Lichess puzzle database' });
  await expect(database.first()).toContainText('CC0-1.0');
  const collection = works.filter({ hasText: 'chess-position-analysis-results' });
  await expect(collection.first()).toContainText(
    'neilgd, Liwia Jarocka, Michalina Rudzińska, Margarita Voyska, Vlad Ghita, Fiddler, MIT',
  );
  await expect(works.filter({ hasText: 'Made for this app' }).first()).toBeVisible();
  await expect(works.filter({ hasText: 'chessground' })).toContainText('GPL-3.0-or-later');
  await expect(works.filter({ hasText: 'The Woodpecker Method' })).toContainText('Axel Smith');
  await expect(works.filter({ hasText: 'stockfish' })).toContainText(
    'GPL-3.0 One file was changed. How, it says at its beginning',
  );
  await expect(works.filter({ hasText: 'nn-61e7af4bb97d' })).toContainText('sscg13), CC0-1.0');
  // The app does not contain what its net for screenshots has learned from, so there is a link.
  const merida = works.filter({ hasText: 'merida' });
  await expect(merida).toContainText('Armando Hernandez Marroquin, GPL-2.0-or-later');
  await expect(merida.getByRole('link', { name: 'GPL-2.0-or-later' })).toHaveAttribute(
    'href',
    'https://spdx.org/licenses/GPL-2.0-or-later.html',
  );

  await tab(page, 'Start').click();
  await expect(page.getByRole('link', { name: 'Sources' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible();
});

const code = 'https://github.com/zacdet/freibauer';

test('the page of sources leads to the code that the app was built from', async ({ page }) => {
  await page.goto('./#sources');
  const app = page.getByRole('definition').last();
  await expect(app).toContainText('GPL-3.0-or-later');
  await expect(app.getByRole('link')).toHaveAttribute('href', `${code}/tree/${builtFrom()}`);
});

test('the page of sources leads to the code of the app, even if that came without its history', async ({
  page,
}) => {
  // As if somebody had downloaded the code as an archive and built the app from that. On a second
  // visit, WebKit would not ask for most of these files again.
  await page.route('**/assets/*.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replaceAll(builtFrom(), '') });
  });
  await page.goto('./#sources');
  const app = page.getByRole('definition').last();
  await expect(app).toHaveText('zacdet/freibauer GPL-3.0-or-later');
  await expect(app.getByRole('link')).toHaveAttribute('href', code);
});
