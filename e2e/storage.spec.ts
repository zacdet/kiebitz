import { expect, test } from '@playwright/test';
import { checks } from '../src/progress/storage.checks';

test('the storage of the browser does what every storage has to do', async ({ page }) => {
  await page.goto('./e2e/pages/storage.html');
  const outcomes = await page.waitForFunction(() => 'outcomes' in window && window.outcomes);
  const names = Object.keys(checks);
  expect(await outcomes.jsonValue()).toEqual(
    Object.fromEntries(names.map((name) => [name, 'passed'])),
  );
});
