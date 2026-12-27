import { expect, type Page } from '@playwright/test';

/** Checks that nothing lies outside the window, so that nobody has to scroll. */
export async function nothingOutside(page: Page): Promise<void> {
  const outside = await page.evaluate(() => {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    return [scrollWidth - clientWidth, scrollHeight - clientHeight];
  });
  expect(outside).toEqual([0, 0]);
}

/** Checks that nobody has to scroll sideways either who has set letters twice as large. */
export async function largeLettersFit(page: Page): Promise<void> {
  // As if they were set in the browser
  await page.addStyleTag({ content: ':root { font-size: 200% }' });
  const main = page.getByRole('main');
  expect(await main.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
}
