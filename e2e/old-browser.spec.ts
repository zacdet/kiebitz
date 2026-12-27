import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { ScriptTarget, transpileModule } from 'typescript';

const [german, english] = [
  'Freibauer braucht einen neueren Browser: mindestens Safari 17.4, Chrome 117 oder Firefox 121.',
  'Freibauer needs a newer browser: at least Safari 17.4, Chrome 117 or Firefox 121.',
];

for (const [name, understands] of [
  ['a browser that is a little too old', true],
  ['a browser that does not even understand the app', false],
] as const) {
  test(`${name} says so instead of staying empty`, async ({ page }) => {
    // Of all the JavaScript that the app needs, this came to browsers last.
    await page.addInitScript(() => Reflect.deleteProperty(Map, 'groupBy'));
    if (!understands) await page.route('**/assets/*.js', (route) => route.abort());
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await page.goto('./#practice', { waitUntil: 'networkidle' });
    for (const text of [german, english]) await expect(page.getByText(text)).toBeVisible();
    // Nothing else is there, not even half of the app.
    await expect(page.locator('body')).toHaveText(`${german} ${english}`, { useInnerText: true });
    expect(errors).toEqual([]);
  });
}

test('any other browser gets the app and reads nothing about that', async ({ page }) => {
  // Once the app no longer uses it, nobody has to be turned away for the lack of it.
  await page.addInitScript(() => {
    const { groupBy } = Map;
    Map.groupBy = ((...args: Parameters<typeof groupBy>) => {
      document.documentElement.dataset.grouped = 'yes';
      return groupBy.apply(Map, args);
    }) as typeof groupBy;
  });
  await page.goto('./#practice');
  await expect(page.getByRole('link', { name: 'Punish mistakes' })).toBeVisible();
  for (const text of [german, english]) await expect(page.getByText(text)).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('data-grouped', 'yes');
});

test('even very old browsers understand what asks for it', () => {
  const script = readFileSync('public/old-browser.js', 'utf8');
  const [old, latest] = [ScriptTarget.ES5, ScriptTarget.ESNext].map(
    (target) => transpileModule(script, { compilerOptions: { target } }).outputText,
  );
  // Nothing in it would have to be translated for them.
  expect(old).toBe(latest);
});

test('the README names the same browsers', () => {
  const browsers = (text: string) => text.match(/(Safari|Chrome|Firefox) \d+(\.\d+)?/g);
  expect(browsers(readFileSync('README.md', 'utf8'))).toEqual(browsers(english));
});
