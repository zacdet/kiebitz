import { expect, test, type Locator, type Page } from '@playwright/test';
import { openBoard, ScreenBoard, START } from './support/board';
import { brightness, contrast } from './support/colours';
import { replaceEngine } from './support/engine';
import { suggestsSomething } from './support/home';
import { blockStorage } from './support/progress';
import { openFirstPuzzle, servePuzzles } from './support/round';
import { tab } from './support/tabs';

/** Opens a page that has a board and says whose turn it is. */
async function openAnalysis(page: Page): Promise<ScreenBoard> {
  await replaceEngine(page);
  await page.goto('./#analysis');
  const board = new ScreenBoard(page);
  await board.shows(START);
  return board;
}

const languages = [
  {
    locale: 'de-AT',
    lang: 'de',
    name: 'Deutsch',
    turn: 'Weiß am Zug',
    flip: 'Brett drehen',
    practice: 'Üben ändert deine Wertung nicht.',
  },
  {
    locale: 'en-GB',
    lang: 'en',
    name: 'English',
    turn: 'White to move',
    flip: 'Flip board',
    practice: 'Practice does not change your rating.',
  },
];

for (const { locale, lang, turn, flip } of languages) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${lang}, ${colorScheme}`, () => {
      test.use({ locale, colorScheme });

      test('follows the language and the colours of the system', async ({ page }, testInfo) => {
        await openAnalysis(page);
        await expect(page.getByText(turn)).toBeVisible();
        await expect(page.getByRole('button', { name: flip })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);

        await page.screenshot({ path: testInfo.outputPath(`${lang}-${colorScheme}.png`) });
        const ground = await brightness(page, { x: 0, y: 0 });
        if (colorScheme === 'light') expect(ground).toBeGreaterThan(0.85);
        else expect(ground).toBeLessThan(0.15);
        // The writing has to change with the ground.
        for (const writing of [page.getByText(turn), page.getByRole('button', { name: flip })]) {
          expect(await contrast(page, (await writing.boundingBox())!)).toBeGreaterThan(4.5);
        }
      });
    });
  }
}

test('changes the language without touching the board', async ({ page }) => {
  const board = await openAnalysis(page);
  await board.drag('e2', 'e4');
  await board.click('e5', 'right');
  await expect(page.getByText('Black to move')).toBeVisible();

  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByText('Schwarz am Zug')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  expect(await board.drawings()).toEqual(['e5']);

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText('Black to move')).toBeVisible();
});

for (const asked of languages) {
  const chosen = languages.find((language) => language !== asked)!;
  test.describe(`in a browser that asks for ${asked.lang}`, () => {
    test.use({ locale: asked.locale });

    test(`whoever has chosen ${chosen.lang} finds it again, from the first moment on`, async ({
      page,
      context,
    }) => {
      await openAnalysis(page);
      await page.getByRole('button', { name: chosen.name }).click();
      await expect(page.getByText(chosen.turn)).toBeVisible();

      await context.addInitScript(listen);
      await page.reload();
      const second = await context.newPage();
      await second.goto('./#practice');
      // All of this is there at once, before the app has read any results.
      for (const [window, right, wrong] of [
        [page, chosen.turn, asked.turn],
        [second, chosen.practice, asked.practice],
      ] as const) {
        await expect(window.getByText(right)).toBeVisible();
        const said = await window.evaluate(() => (globalThis as unknown as Listening).said());
        expect(said).toContain(right);
        expect(said).not.toContain(wrong);
      }
    });

    test('without a choice that it knows, the app goes by the browser and keeps nothing', async ({
      page,
    }) => {
      await openAnalysis(page);
      // A later version may speak more languages. And no version keeps anything like "de-AT".
      const unknown = ['fr', chosen.locale].map((value) => ({ 'freibauer.language': value }));
      for (const kept of [{}, ...unknown]) {
        await page.evaluate((kept) => void Object.assign(localStorage, kept), kept);
        await page.reload();
        await expect(page.getByText(asked.turn)).toBeVisible();
        expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(kept);
      }
    });
  });
}

for (const [where, prepare] of [
  [
    'in a browser that forbids to keep anything',
    async (page: Page) => {
      await page.addInitScript(blockStorage);
      await page.addInitScript(blockLocalStorage);
    },
  ],
  [
    'in a browser without any room left',
    async (page: Page) => {
      await page.goto('./#start');
      await page.evaluate(fillLocalStorage);
    },
  ],
] as const) {
  test(`${where}, the app starts and changes the language all the same`, async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    await prepare(page);
    await openAnalysis(page);
    await page.getByRole('button', { name: 'Deutsch' }).click();
    await expect(page.getByText('Weiß am Zug')).toBeVisible();
    // All it cannot do is remember that.
    await page.reload();
    await expect(page.getByText('White to move')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

for (const [screen, deviceScaleFactor] of [
  ['an ordinary screen', 1],
  ['a screen that shows everything a quarter larger', 1.25],
] as const) {
  test.describe(`on ${screen}`, () => {
    test.use({ deviceScaleFactor });

    test('below the board, the buttons begin or end where it does, in every window', async ({
      page,
    }) => {
      await servePuzzles(page);
      await openFirstPuzzle(page, '#puzzle');
      const sides = async (element: Locator) => {
        const { x, width } = (await element.boundingBox())!;
        return { left: x, right: x + width };
      };
      // None of these leaves room for eight squares of whole pixels without a rest.
      for (const [width, height] of [
        [375, 667],
        [390, 844],
        [803, 758],
        [1000, 703],
        [1440, 791],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(async () => {
          const board = await sides(page.locator('cg-board'));
          const [first, last] = await Promise.all(
            ['To the start', 'Flip board'].map((name) => sides(page.getByRole('button', { name }))),
          );
          const isBelow = first!.left < board.right;
          expect(isBelow).toBe(width < 1000);
          const ends = [first!.left - board.left, last!.right - board.right].map(Math.abs);
          if (isBelow) expect(Math.min(...ends)).toBeLessThanOrEqual(1);
          expect((board.right - board.left) % 8).toBe(0);
        }, `${width} pixels wide`).toPass({ timeout: 2_000 });
      }
    });

    test('on the start page, all squares have whole pixels as well', async ({ page }) => {
      await page.goto('./#start');
      await suggestsSomething(page);
      for (const [width, height] of [
        [375, 667],
        [390, 844],
        [1000, 703],
        [1440, 791],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(async () => {
          const board = (await page.locator('cg-board').boundingBox())!;
          expect(board.width % 8).toBe(0);
          expect(board.width).toBeGreaterThanOrEqual(320);
        }, `${width} pixels wide`).toPass({ timeout: 2_000 });
      }
    });
  });
}

for (const address of ['#start', '#puzzle'] as const) {
  test(`the board also fits in browsers that cannot round lengths: ${address}`, async ({
    page,
  }) => {
    // Chrome has done so since version 125.
    let rounds = 0;
    await page.route('**/*.css', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replaceAll('round(', () => (rounds++, 'unknown('));
      await route.fulfill({ response, body });
    });
    await servePuzzles(page);
    await page.goto(`./${address}`);
    await expect(page.locator('cg-board')).toBeInViewport({ ratio: 1 });
    expect(rounds).toBeGreaterThan(0);
    expect((await page.locator('cg-board').boundingBox())!.width).toBeGreaterThanOrEqual(320);
  });
}

test.describe('on a screen 360 pixels wide', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

  test('everything fits and moves can be tapped', async ({ page }, testInfo) => {
    const board = await openBoard(page);
    await board.tap('e2');
    await board.tap('e4');
    await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await board.shows(START);

    for (const element of [page.locator('cg-board'), ...(await page.getByRole('button').all())]) {
      await expect(element).toBeInViewport({ ratio: 1 });
    }
    const scrollable = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(scrollable).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('narrow.png') });
  });
});

/** Runs in the page: the browser does not even let the app look at `localStorage`. */
function blockLocalStorage(): void {
  Object.defineProperty(window, 'localStorage', {
    get: () => {
      throw new DOMException('The storage is blocked', 'SecurityError');
    },
  });
}

/** Runs in the page: other websites under this address have taken all the room in `localStorage`. */
function fillLocalStorage(): void {
  for (let size = 2 ** 22; size >= 1; size /= 2) {
    try {
      for (let i = 0; ; i++) localStorage.setItem(`${size}.${i}`, 'x'.repeat(size));
    } catch {
      // Something smaller may still fit.
    }
  }
}

interface Listening {
  said: () => string;
}

/** Runs in the page: remembers everything that the app says, even if it is gone at once. */
function listen(): void {
  const all = new Set<string>();
  const look = () => all.add(document.querySelector<HTMLElement>('#app')?.innerText ?? '');
  const everything = { attributes: true, characterData: true, childList: true, subtree: true };
  new MutationObserver(look).observe(document, everything);
  Object.assign(window, { said: () => [...all].join('\n') });
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [500, 800]) {
    test(`the tabs of a window behind another are pale, but easy to read, ${colorScheme}, ${width} wide`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 700 });
      await page.goto('./#profile');
      const others = tab(page, 'Start');
      const current = tab(page, 'Profile');
      const readable = async (name: Locator) =>
        contrast(page, (await name.locator('span').boundingBox())!);
      await expect(current).toHaveAttribute('aria-current');
      const inFront = [await readable(others), await readable(current)];
      // This is how the Mac app says it.
      await page.evaluate(() => (document.documentElement.dataset.window = 'behind'));
      const behind = [await readable(others), await readable(current)];
      expect(Math.min(...behind)).toBeGreaterThan(4.5);
      expect(behind[1]).toBeLessThan(inFront[1]!);
      expect(behind[0]).toBeLessThan(inFront[0]!);
    });
  }
}
