import { expect, test, type Locator, type Page } from '@playwright/test';
import { demos } from '../content/demos';
import { skipDemo } from './support/demo';
import { otherLinks } from './support/home';
import { blockStorage } from './support/progress';
import { answer, servePuzzles } from './support/round';
import { arrow, isCalled, tab, textOn } from './support/tabs';

// The first click of a double click may lead to another page. The second one is not meant for it.

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, locale: 'de-DE' });

test('on the way to an exercise and back, a double click goes only one step', async ({ page }) => {
  await servePuzzles(page);
  await page.goto('./#start');
  await tab(page, 'Practise').click();
  const exercise = page.getByRole('link', { name: 'Doppelangriff und Abzug' });
  await expect(exercise).toBeVisible();
  // The mouse is still on the tab.
  await clickAgain(page);
  await exercise.hover();
  await clickAgain(page);
  await page.getByText('Üben ändert deine Wertung nicht.').hover();
  await clickAgain(page);
  // A new click does something.
  await exercise.click();

  await expect(arrow(page)).toHaveAccessibleName('Zurück zu Üben');
  await arrow(page).click();
  await expect(exercise).toBeVisible();
  await clickAgain(page);
  await tab(page, 'Start').click();
  await expect(page.getByRole('link', { name: 'Aufgabe lösen' })).toBeVisible();
});

test('where the page before has an arrow as well, a double click goes only one step back', async ({
  page,
}) => {
  await page.goto('./#games/nobody');
  await arrow(page).click();
  await isCalled(page, 'Deine Partien');
  await clickAgain(page);
  await arrow(page).click();
  await isCalled(page, 'Spielen');
});

test('a double click does nothing on the outcome of an exercise, nor in the round after it', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#practice/doubleAttack');
  await skipDemo(page);
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Auswertung' }).click();
  const title = page.getByRole('heading', { level: 2 });
  await expect(title).toHaveText('1 von 1 gelöst');
  await clickAgain(page);
  const all = page.getByRole('link', { name: 'Alle Übungen' });
  await all.hover();
  await clickAgain(page);

  await page.getByRole('button', { name: 'Noch eine Runde' }).click();
  const flip = page.getByRole('button', { name: 'Brett drehen' });
  await flip.hover();
  await clickAgain(page);
  // White is still at the bottom, or this would play something else.
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Auswertung' }).click();
  await page.getByRole('link', { name: 'Weiter' }).click();
  await clickAgain(page);
  await expect(page.getByRole('link', { name: 'Aufgabe lösen' })).toBeVisible();
});

test('a double click on any link of the start page goes only one step', async ({ page }) => {
  await servePuzzles(page);
  await page.goto('./#start');
  const links = page.getByRole('main').getByRole('link');
  const back = tab(page, 'Start');
  const count = 1 + otherLinks.length;
  for (let i = 0; i < count; i++) {
    // What is next is the first of them, and it comes a moment later than the others.
    await expect(links).toHaveCount(count);
    await links.nth(i).click();
    await back.hover();
    await clickAgain(page);
    await back.click();
  }
});

test('in the test, a double click does nothing on the first puzzle, nor on the outcome', async ({
  page,
}) => {
  // The test is over when no puzzle is left, so its first one is also its last one.
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#test');
  await page.getByRole('button', { name: 'Ich kenne die Regeln' }).click();
  const skip = page.getByRole('link', { name: 'Test überspringen' });
  await expect(page.getByRole('banner')).toContainText('1 von 20');
  await clickAgain(page);
  await skip.hover();
  await clickAgain(page);

  await answer(page, () => true);
  await page.getByRole('button', { name: 'Auswertung' }).click();
  const title = page.getByRole('heading', { level: 2 });
  await expect(title).toHaveText('1 von 1 gelöst');
  await clickAgain(page);
  const profile = page.getByRole('main').getByRole('link', { name: 'Profil' });
  await profile.hover();
  await clickAgain(page);
  await profile.click();
  await isCalled(page, 'Profil');
});

test('whoever uses the keyboard gets from page to page as well', async ({ page }) => {
  await servePuzzles(page);
  await page.goto('./#start');
  await tab(page, 'Practise').press('Enter');
  await page.getByRole('link', { name: 'Doppelangriff und Abzug' }).press('Enter');
  await arrow(page).press('Enter');
  await tab(page, 'Start').press('Enter');
  await expect(page.getByRole('link', { name: 'Aufgabe lösen' })).toBeVisible();
});

// The buttons stand next to the text on a wide screen, and below it on a narrow one.
for (const { width, height } of [
  { width: 1280, height: 720 },
  { width: 360, height: 640 },
]) {
  test.describe(`on a screen of ${width} x ${height} pixels`, () => {
    test.use({ viewport: { width, height } });

    test('a double click does nothing on the puzzle after a demo, nor on the demo', async ({
      page,
    }) => {
      await servePuzzles(page);
      await page.goto('./#practice/doubleAttack');
      const status = page.getByRole('status');
      // The puzzle has it as well, and stays behind the demo.
      const name = textOn(page, 'Taktik: Doppelangriff und Abzug').filter({ visible: true });
      const example = page.getByRole('button', { name: 'Beispiel' });
      const skip = page.getByRole('button', { name: 'Überspringen' });
      const showsOnly = async (text: string, ...places: Locator[]) => {
        await expect(status).toHaveText(text);
        // The mouse is still where the button was.
        await clickAgain(page);
        for (const place of places) {
          await place.hover();
          await clickAgain(page);
        }
        await expect(status).toHaveText(text);
      };

      await skip.click();
      await showsOnly('Finde den besten Zug für Weiß', status, name, example);
      await example.click();
      await showsOnly(demos.doubleAttack.steps[0]!.text.de, status, name, skip);
      await page.clock.runFor('01:00');
      await page.getByRole('button', { name: 'Du bist dran' }).click();
      await showsOnly('Finde den besten Zug für Weiß', status, name, example);
    });
  });
}

// What is where the button was depends on the window: a number, the link, or nothing at all.
for (const { width, height, keeps } of [
  { width: 1280, height: 500, keeps: true },
  { width: 1280, height: 500, keeps: false },
  { width: 360, height: 640, keeps: true },
  { width: 360, height: 640, keeps: false },
]) {
  const screen = `${width} x ${height} pixels${keeps ? '' : ', without a place to keep results'}`;
  test.describe(`on a screen of ${screen}`, () => {
    test.use({ viewport: { width, height } });

    test('a double click on the button for the outcome of a mixed round does nothing there', async ({
      page,
    }) => {
      if (!keeps) await page.addInitScript(blockStorage);
      await servePuzzles(page);
      await page.goto('./#mixed');
      // Only a whole round is sure to have a puzzle on strategy, and so a number in every row.
      for (let place = 1; place <= 10; place++) {
        await answer(page, () => true);
        await page.getByRole('button', { name: /^(Nächste Aufgabe|Auswertung)$/ }).click();
      }
      const title = page.getByRole('heading', { level: 2 });
      await expect(title).toHaveText('10 von 10 gelöst');
      await clickAgain(page);
      const number = page.getByRole('definition').filter({ hasText: '±' }).last();
      await number.hover({ position: onFirstDigit });
      await clickAgain(page);
      const link = page.getByRole('main').getByRole('link', { name: 'Profil' });
      await link.hover();
      await clickAgain(page);
      await link.click();
      await isCalled(page, 'Profil');
    });
  });
}

/** Where a number begins, inside of its box */
const onFirstDigit = { x: 5, y: 10 };

/** The second click of a double click, wherever the mouse is. It neither marks nor opens anything. */
async function clickAgain(page: Page) {
  const look = () => page.evaluate(() => [location.hash, getSelection()!.toString()]);
  const before = await look();
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  expect(await look()).toEqual(before);
}
