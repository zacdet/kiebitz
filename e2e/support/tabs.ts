import { test as base, expect, type Page } from '@playwright/test';
import { everythingInReach } from './window';

/** What the tabs are called, in the order in which they stand. */
export const tabNames = {
  en: ['Start', 'Practise', 'Play', 'Analyse', 'Profile'],
  de: ['Start', 'Üben', 'Spielen', 'Analysieren', 'Profil'],
} as const;

export type Tab = (typeof tabNames)['en'][number];

const bar = (page: Page) => page.getByRole('navigation', { name: /^(Tabs|Reiter)$/ });

/** One of the tabs, by its English name. */
export const tab = (page: Page, name: Tab) =>
  bar(page).getByRole('link').nth(tabNames.en.indexOf(name));

/** The arrow that leads back. Most pages have one, at the left end of the bar at the top. */
export const arrow = (page: Page) => page.getByRole('banner').getByLabel(/^(Back to|Zurück zu) /);

/** Checks that all of the tabs are there, and that this one belongs to the page. */
export async function hasTab(page: Page, name: Tab): Promise<void> {
  const isGerman = (await page.locator('html').getAttribute('lang')) === 'de';
  const names = tabNames[isGerman ? 'de' : 'en'];
  const all = ['- /children: equal', ...names.map((one) => `- link "${one}"`)];
  await expect(bar(page)).toMatchAriaSnapshot(all.join('\n'));
  await expect(bar(page).locator('[aria-current]')).toHaveCount(1);
  await expect(tab(page, name)).toHaveAttribute('aria-current');
}

/**
 * Checks what the page is called. It has one heading of the first level, even where that is only
 * there for screen readers, and the document has the same name.
 */
export async function isCalled(page: Page, name: string | RegExp): Promise<void> {
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(name);
  await expect(page).toHaveTitle(`${await heading.textContent()} – Freibauer`);
}

/** This text on the page. Its name may be the same, but only screen readers say that there. */
export const textOn = (page: Page, text: string, options?: { exact: boolean }) =>
  page.getByText(text, options).and(page.locator(':not(h1)'));

/** Where the tabs are in this window, at the beginning and at the end of the page. */
async function places(page: Page) {
  return bar(page).evaluate((bar) => {
    const { body, documentElement: root } = document;
    const scroller = getComputedStyle(body).overflowY === 'auto' ? body : root;
    const before = scroller.scrollTop;
    const found = [0, scroller.scrollHeight].map((top) => {
      scroller.scrollTop = top;
      return [...bar.querySelectorAll('a')].map((link) => {
        const { x, y, width, height } = link.getBoundingClientRect();
        return [x, y, width, height].map((side) => Math.round(10 * side) / 10);
      });
    });
    scroller.scrollTop = before;
    const { fontSize } = getComputedStyle(root);
    return { window: `${innerWidth} x ${innerHeight}, ${fontSize}, ${root.lang}`, found };
  });
}

/** For tests that compare where the tabs are on a page and on the start page. */
export const test = base.extend<object, { onStart: Map<string, unknown> }>({
  /** Where they are there, in every window. However far somebody scrolls, that stays the same. */
  onStart: [
    async ({ browser }, use, { project }) => {
      const { baseURL } = project.use;
      const page = await browser.newPage({
        baseURL,
        serviceWorkers: 'block',
        deviceScaleFactor: 1,
      });
      const all = new Map<string, unknown>();
      await page.goto('./#start');
      await everythingInReach(page, '#start', async () => {
        const { window, found } = await places(page);
        all.set(window, [found[0], found[0]]);
      });
      await page.close();
      await use(all);
    },
    { scope: 'worker' },
  ],
});

/** Checks that the tabs are where they are on the start page, also when somebody has scrolled. */
export async function tabsStay(page: Page, onStart: Map<string, unknown>): Promise<void> {
  const { window, found } = await places(page);
  expect(found, window).toEqual(onStart.get(window));
}
