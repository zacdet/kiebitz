import { expect, type Locator, type Page } from '@playwright/test';
import { speak } from './language';

/** The page says this in both languages, and neither of them needs more than two lines. */
export async function says(
  page: Page,
  sentence: Locator,
  { en, de }: { en: string; de: string },
): Promise<void> {
  for (const [text, other] of [
    [en, 'Deutsch'],
    [de, 'English'],
  ] as const) {
    await expect(sentence).toHaveText(text);
    const lines = await sentence.evaluate((element) => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return new Set([...text.getClientRects()].map(({ top }) => Math.round(top))).size;
    });
    expect(lines, text).toBeLessThanOrEqual(2);
    await speak(page, other);
  }
}
