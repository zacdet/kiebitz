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
