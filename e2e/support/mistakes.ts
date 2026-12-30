import { expect, type Page } from '@playwright/test';

/**
 * Checks how many mistakes are due on the list of what somebody can practise. The number is there as
 * soon as the app knows it, but nobody sees a 0.
 */
export async function areDue(page: Page, count: number): Promise<void> {
  const row = page.getByRole('listitem').filter({ hasText: /^Your mistakes/ });
  const number = row.getByText('Due:').locator('..');
  await expect(number).toHaveText(`Due: ${count}`);
  await expect(number).toBeVisible({ visible: count > 0 });
  await expect(row.getByRole('link')).toHaveCount(count > 0 ? 1 : 0);
}
