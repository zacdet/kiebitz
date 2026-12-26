import { expect, test } from '@playwright/test';
import { ScreenBoard, START } from './support/board';

test('opens with a board in the start position', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Freibauer' })).toBeVisible();
  await new ScreenBoard(page).shows(START);
});
