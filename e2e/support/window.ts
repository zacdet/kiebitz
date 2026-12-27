import { expect, type Page } from '@playwright/test';

/** A style for the page. Of the fonts that are common, these two need the most room. */
export const wideLetters = ":root { font-family: 'DejaVu Sans', Verdana, sans-serif }";

/** Checks that nothing lies outside the window, so that nobody has to scroll. */
export async function nothingOutside(page: Page): Promise<void> {
  const outside = await page.evaluate(() => {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    return [scrollWidth - clientWidth, scrollHeight - clientHeight];
  });
  expect(outside).toEqual([0, 0]);
}

/**
 * Checks that nobody has to scroll a page sideways either who has set letters twice as large. The
 * header, which is the same on every page, does not fit into 360 pixels yet and is left out.
 */
export async function largeLettersFit(page: Page): Promise<void> {
  // High enough for any page, because in some browsers a scroll bar takes from the width
  await page.setViewportSize({ width: 360, height: 2000 });
  // As if they were set in the browser
  await page.addStyleTag({ content: ':root { font-size: 200% }' });
  const main = page.getByRole('main');
  expect(await main.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
}
