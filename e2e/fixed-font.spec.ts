import { expect, test } from '@playwright/test';

test('a text is as wide as on any other computer', async ({ page }) => {
  await page.goto('./#sources');
  const widths = await page.evaluate(() =>
    ['normal', 'bold'].map((weight) => {
      const text = document.body.appendChild(document.createElement('span'));
      text.textContent = 'Springer schlägt f7 ✓ ✗';
      text.style.fontWeight = weight;
      return text.getBoundingClientRect().width;
    }),
  );
  console.log(`WIDTHS ${test.info().project.name} ${process.platform} ${JSON.stringify(widths)}`);
  expect(widths.map((width) => width.toFixed(1))).toEqual(['189.0', '210.9']);
});
