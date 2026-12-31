import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Parts } from './pages/parts-state';
import { contrastBetween } from './support/colours';
import { tooSmallForFingers, wrongLook } from './support/look';
import { tabKey } from './support/window';

// The parts that all pages have in common, on a page that has nothing else.

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

test.beforeEach(({ page }) => page.goto('./e2e/pages/parts.html'));

const main = (page: Page) => page.getByRole('button', { name: 'Go on', exact: true });

const clicked = (page: Page, main: number, others = 0) =>
  expect(page.getByRole('status')).toHaveText(`Main ${main}, others ${others}`);

const change = (page: Page, changes: Partial<Parts>) =>
  page.evaluate(
    (changes) =>
      (window as unknown as { change: (changes: Partial<Parts>) => void }).change(changes),
    changes,
  );

test('Enter does the same as a click on the main button', async ({ page }) => {
  await main(page).click();
  await clicked(page, 1);
  await page.getByText('Main 1').click();
  await page.keyboard.press('Enter');
  await clicked(page, 2);
  // Whoever has chosen the button itself does not click on it twice.
  await main(page).focus();
  await page.keyboard.press('Enter');
  await clicked(page, 3);
});

test('a key that stays down counts once', async ({ page }) => {
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await clicked(page, 1);
  await page.keyboard.press('Enter');
  await clicked(page, 2);
});

test('a key that stays down on the main button counts once as well', async ({ page }) => {
  await main(page).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await clicked(page, 1);
});

test('a grey button and a row can stay chosen, and one can see that', async ({ page }) => {
  const parts = ['Delete', 'A button'].map((name) => page.getByRole('button', { name }));
  const looks = () =>
    Promise.all(parts.map((one) => one.evaluate((part) => getComputedStyle(part).backgroundColor)));
  const before = await looks();
  await parts[0]!.click();
  await page.mouse.move(0, 0);
  for (const [i, part] of parts.entries()) {
    await expect(part).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await looks())[i]).not.toBe(before[i]);
  }
  expect(await page.evaluate(wrongLook)).toEqual([]);
});

test('with another key held down as well, Enter means something else', async ({ page }) => {
  for (const key of ['Shift', 'Alt', 'Control', 'Meta']) await page.keyboard.press(`${key}+Enter`);
  await clicked(page, 0);
});

for (const { why, changes } of [
  { why: 'it is disabled', changes: { disabled: true } },
  { why: 'it is hidden', changes: { hidden: true } },
  { why: 'something lies on it', changes: { covered: true } },
  { why: 'a question is open', changes: { dialog: true } },
  { why: 'there are two of them', changes: { second: true } },
] satisfies { why: string; changes: Partial<Parts> }[]) {
  test(`Enter does nothing while ${why}`, async ({ page }) => {
    await change(page, changes);
    await page.keyboard.press('Enter');
    await clicked(page, 0);
    const nothing = Object.fromEntries(Object.keys(changes).map((key) => [key, false]));
    await change(page, nothing);
    await page.keyboard.press('Enter');
    await clicked(page, 1);
  });
}

test('whatever else is chosen gets the key', async ({ page }) => {
  const others: Locator[] = [
    page.getByRole('link', { name: 'A link', exact: true }).first(),
    page.getByRole('textbox'),
    page.getByRole('slider'),
    page.getByRole('button', { name: 'Black' }),
    page.getByRole('button', { name: 'Not now' }),
  ];
  for (const other of others) {
    await other.focus();
    await page.keyboard.press('Enter');
    await clicked(page, 0);
  }
  await page.getByRole('button', { name: 'Look back' }).focus();
  await page.keyboard.press('Enter');
  await clicked(page, 0, 1);
});

test('a question behind something else does not get the key', async ({ page }) => {
  await change(page, { dialog: true });
  await page.getByRole('dialog').evaluate((question) => question.setAttribute('hidden', ''));
  await page.keyboard.press('Enter');
  await clicked(page, 1);
});

test('a click on a piece does not choose it, so Enter still belongs to the main button', async ({
  page,
}) => {
  await page.getByText('A piece', { exact: true }).click();
  await page.keyboard.press('Enter');
  await clicked(page, 1);
});

test('what is under the mouse or pressed shows it, and one can still read it', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const row = page.getByRole('list').getByRole('link');
  const parts = [main(page), button('Look back'), button('Black'), row];
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const part of parts) {
      const look = () =>
        part.evaluate((one) => {
          const { backgroundColor, color } = getComputedStyle(one);
          return `${backgroundColor} ${color}`;
        });
      const seen: string[] = [];
      const isNew = async () => {
        await expect.poll(async () => seen.includes(await look())).toBe(false);
        seen.push(await look());
        const pale = (await page.evaluate(wrongLook)).filter((what) => /contrast/.test(what));
        expect(pale).toEqual([]);
      };
      await page.mouse.move(0, 0);
      seen.push(await look());
      await part.hover();
      await isNew();
      await page.mouse.down();
      await isNew();
      // Let go of it elsewhere, so that nothing happens.
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`one can see what the keyboard has chosen: ${colorScheme}`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.getByRole('status').click();
    await page.keyboard.press(tabKey(browserName));
    await expect(main(page)).toBeFocused();
    // The ring is two pixels away from the button and two pixels wide.
    const { x, y, height } = (await main(page).boundingBox())!;
    const middle = y + height / 2;
    const ring = await contrastBetween(page, { x: x - 3, y: middle }, { x: x - 8, y: middle });
    expect(ring).toBeGreaterThan(3);
  });
}

test('a disabled button does nothing, but the keyboard can still choose it', async ({
  page,
  browserName,
}) => {
  await change(page, { disabled: true });
  await expect(main(page)).toBeDisabled();
  await main(page).click({ force: true });
  await page.getByRole('button', { name: 'Not now' }).click({ force: true });
  await clicked(page, 0);
  await page.getByText('Main 0').click();
  await page.keyboard.press(tabKey(browserName));
  await expect(main(page)).toBeFocused();
});

test('out of a few that stand side by side, one is chosen', async ({ page }) => {
  const side = page.getByRole('group', { name: 'Side' });
  const pressed = side.locator('[aria-pressed=true]');
  await expect(pressed).toHaveText('White');
  const places = () =>
    side.getByRole('button').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().x));
  const before = await places();
  await side.getByRole('button', { name: 'Black' }).click();
  await expect(pressed).toHaveText('Black');
  // Its bold letters are wider.
  expect(await places()).toEqual(before);
  const fixed = page.getByRole('group', { name: 'Fixed' });
  await fixed
    .getByRole('button', { name: 'Two, in other words', exact: true })
    .click({ force: true });
  await expect(fixed.locator('[aria-pressed=true]')).toHaveText('One');
});

test('a row leads somewhere, does something, or is only a text', async ({ page }) => {
  const box = page.getByRole('list');
  await expect(box.getByRole('link')).toHaveAccessibleName('A link More about it Due: 15');
  await expect(box.getByRole('listitem')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Rows' })).toBeVisible();
  await expect(page.getByText('A sentence about them')).toBeVisible();
  await box.getByRole('button', { name: 'A button' }).click();
  await clicked(page, 0, 1);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  test('every part is large enough', async ({ page }) => {
    // These two are not among the parts.
    await page.evaluate(() =>
      document
        .querySelectorAll('main > :is(input, a[href="#link"])')
        .forEach((one) => one.remove()),
    );
    expect(await page.evaluate(tooSmallForFingers)).toEqual([]);
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`where a system replaces the colours, every part can still be told: ${colorScheme}`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can imitate that');
    await page.emulateMedia({ colorScheme, forcedColors: 'active' });
    // From outside of it to its edge
    const edge = async (element: Locator) => {
      const { x, y, height } = (await element.boundingBox())!;
      const middle = Math.floor(y + height / 2);
      return contrastBetween(page, { x: x - 4, y: middle }, { x, y: middle });
    };
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    expect(await edge(button('Go on'))).toBeGreaterThan(3);
    expect(await edge(button('Look back'))).toBeGreaterThan(1.5);
    const left = async (name: string) => {
      const { x, y, height } = (await button(name).boundingBox())!;
      return { x: x + 6, y: y + height / 2 };
    };
    expect(await contrastBetween(page, await left('White'), await left('Black'))).toBeGreaterThan(
      3,
    );
  });
}

test('a row of a box can be a button as well, and a box can hold terms', async ({ page }) => {
  await page.getByRole('button', { name: 'An answer' }).click();
  await clicked(page, 0, 1);
  await expect(page.getByRole('term')).toHaveText('A term');
  await expect(page.getByRole('definition')).toHaveText('What it is');
});
