import type { Page } from '@playwright/test';

/** Whoever opens an exercise for the first time sees its demo first. */
export async function skipDemo(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Skip|Überspringen)$/ }).click();
}
