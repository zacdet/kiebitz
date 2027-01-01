import { expect, type Page } from '@playwright/test';

/** The languages that the app speaks, as they are called on its button for each. */
export type Spoken = 'Deutsch' | 'English';

const codes = { Deutsch: 'de', English: 'en' } as const;

/**
 * Changes the language without leaving the page, so all that is there stays: a puzzle, a warning or
 * an open window. A player does that on the profile, see `choose`. But to go there and back would
 * begin most pages anew. This does what the buttons do, with the very module that they use.
 */
export async function speak(page: Page, language: Spoken): Promise<void> {
  const code = codes[language];
  await page.evaluate(async (code) => {
    const scripts = document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>(
      'script[type=module][src], link[rel=modulepreload]',
    );
    for (const script of scripts) {
      // They are all there already, so this only returns what they share with each other.
      const shared: object = await import('src' in script ? script.src : script.href);
      for (const one of Object.values(shared)) {
        if (one?.current !== 'de' && one?.current !== 'en') continue;
        one.current = code;
        return;
      }
    }
    throw new Error('No script shares the language');
  }, code);
  await expect(page.locator('html')).toHaveAttribute('lang', code);
}

/** The language that the page does not speak at the moment */
export const otherLanguage = async (page: Page): Promise<Spoken> =>
  (await page.locator('html').getAttribute('lang')) === 'de' ? 'English' : 'Deutsch';

/** Chooses the language on the profile, as the player does. */
export async function choose(page: Page, language: Spoken): Promise<void> {
  await page.getByRole('main').getByRole('button', { name: language }).click();
}
