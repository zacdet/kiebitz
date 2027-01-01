import { expect, type Locator, type Page } from '@playwright/test';
import { hand, isRead, moves, openWith, status } from './support/analysis';
import { ScreenBoard, START } from './support/board';
import { brightness, contrast } from './support/colours';
import { replaceEngine } from './support/engine';
import {
  afterTwo,
  beginGame,
  findingsFor,
  foolsMate,
  longGames,
  mated,
  sensible,
} from './support/game';
import { choose, type Spoken } from './support/language';
import { keep, readUnfinishedGame } from './support/progress';
import { bringGame, reviewedGame } from './support/review';
import { answer, forTheTest, servePuzzles } from './support/round';
import { arrow, hasTab, isCalled, tab, tabNames, test, type Tab } from './support/tabs';
import { enlargeLetters, tabKey } from './support/window';

// `every-page.spec.ts` sees to it that every page has the same tabs, in every window. This is about
// where they and the arrow lead. WebKit takes much longer to draw a large board.
test.use({ deviceScaleFactor: 1 });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Checks what a page is called, which tab it belongs to, and what the arrow says, if there is one. */
async function isOn(page: Page, name: string | RegExp, its: Tab, back?: string): Promise<void> {
  await isCalled(page, name);
  await hasTab(page, its);
  if (back) await expect(arrow(page)).toHaveAccessibleName(back);
  else await expect(arrow(page)).toBeHidden();
}

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('every page says what it is called, and the arrow leads to the first one of its tab', async ({
    page,
  }) => {
    await servePuzzles(page, forTheTest);
    /** Where the arrow leads, unless there is none, comes last. */
    const pages: [address: string, name: string, its: Tab, back?: string][] = [
      ['#start', 'Start', 'Start'],
      // There is no such page.
      ['#nowhere', 'Start', 'Start'],
      ['#practice', 'Üben', 'Practise'],
      ['#practice/endgame', 'Üben', 'Practise'],
      ['#test', 'Test', 'Practise', 'Üben'],
      ['#mixed', 'Gemischte Runde', 'Practise', 'Üben'],
      ['#practice/zugzwang', 'Endspiel: Zugzwang', 'Practise', 'Üben'],
      ['#practice/mistakes', 'Deine Fehler', 'Practise', 'Üben'],
      ['#puzzle', 'Einzelne Aufgabe', 'Practise', 'Üben'],
      ['#play', 'Spielen', 'Play'],
      ['#games', 'Deine Partien', 'Play', 'Spielen'],
      ['#read-in', 'Partien einlesen', 'Play', 'Spielen'],
      ['#analysis', 'Analysieren', 'Analyse'],
      ['#analysis/4k3/4p3/8/8/8/8/4P3/4K3_w_-_-_0_1', 'Analysieren', 'Analyse'],
      ['#profile', 'Profil', 'Profile'],
      ['#progress', 'Fortschritt', 'Profile', 'Profil'],
      ['#sources', 'Quellen', 'Profile', 'Profil'],
    ];
    for (const [address, name, its, back] of pages) {
      await page.goto(`./${address}`);
      await isOn(page, name, its, back && `Zurück zu ${back}`);
      // For a screen reader, it makes a difference whether the tab leads to this very page.
      await expect(tab(page, its)).toHaveAttribute('aria-current', back ? 'true' : 'page');
      if (!back) continue;
      await arrow(page).click();
      await isOn(page, back, its);
    }
  });

  test('during a round, the tabs make room for the counter', async ({ page }) => {
    await servePuzzles(page, forTheTest);
    await page.goto('./#mixed');
    const counter = page.getByRole('banner').getByText('1 von 10');
    await expect(counter).toBeVisible();
    // In the first of these windows, the tabs are only just at the top. In German, they need more room.
    for (const width of [560, 590, 700, 1000]) {
      await page.setViewportSize({ width, height: 758 });
      const [back, tabs, count] = await Promise.all(
        [arrow(page), page.getByRole('navigation'), counter].map((one) => one.boundingBox()),
      );
      const [left, right] = [tabs!.x - back!.x - back!.width, count!.x - tabs!.x - tabs!.width];
      expect(left, `beside the arrow, ${width} wide`).toBeGreaterThanOrEqual(8);
      expect(right, `beside the counter, ${width} wide`).toBeGreaterThanOrEqual(8);
    }
  });
});

test('a game is called after the opponent, and the arrow leads from there to all games', async ({
  page,
}) => {
  await readUnfinishedGame(page);
  const back = 'Back to Your games';
  await page.goto('./#games/g1');
  await isOn(page, 'Review', 'Play', back);
  await page.goto('./#games/g2');
  await isOn(page, /^Game against opponent \d$/, 'Play', back);
  await page.goto('./#play');
  await isOn(page, /^Game against opponent \d$/, 'Play', back);
  await arrow(page).click();
  await isOn(page, 'Your games', 'Play', 'Back to Play');
});

test('whoever clicks on the tab of their game still has it, even when it has just ended', async ({
  page,
}) => {
  await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white');
  const name = `Game against opponent ${sensible}`;
  await play('f2f3 e7e5');
  const isStillThere = async (position: string, words: string) => {
    await isOn(page, name, 'Play', 'Back to Your games');
    await expect(tab(page, 'Play')).toHaveAttribute('aria-current', 'page');
    await board.shows(position);
    await expect(status(page)).toHaveText(words);
  };
  await tab(page, 'Play').click();
  await isStillThere(afterTwo, 'It is your turn');
  await board.play('g2g4');
  const isLost = `Checkmate, opponent ${sensible} has won`;
  await isStillThere(mated, isLost);
  await tab(page, 'Play').click();
  await isStillThere(mated, isLost);
});

/** After the first two of these moves */
const opened = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR';

test('whoever clicks on the tab of the analysis board keeps the position and all moves', async ({
  page,
}) => {
  // This comes from its address.
  const { board } = await openWith(page, `${START} w KQkq - 0 1`);
  const address = page.url();
  await board.play('e2e4 e7e5');
  const isStillThere = async () => {
    await isOn(page, 'Analyse', 'Analyse');
    await expect(moves(page)).toHaveCount(2);
    await board.shows(opened);
    expect(page.url()).toBe(address);
  };
  await tab(page, 'Analyse').click();
  await isStillThere();
  // With this key, the browser opens the page once more, somewhere else.
  const opening = page.context().waitForEvent('page');
  await tab(page, 'Analyse').click({ modifiers: ['ControlOrMeta'] });
  const other = await opening;
  await isCalled(other, 'Analyse');
  await new ScreenBoard(other).shows(START);
  await expect(moves(other)).toHaveCount(0);
  await isStillThere();
  // Neither of them is a step on the way back.
  await page.goBack();
  await isCalled(page, 'Sources');
});

test('the same goes for a whole game on the analysis board, and the arrow leads to its review', async ({
  page,
}) => {
  await replaceEngine(page);
  await bringGame(page, reviewedGame('white'));
  await page.goto('./#analysis/game/one/1');
  const board = new ScreenBoard(page);
  // In the game, Black has answered with something else.
  await board.play('e7e5');
  const isStillThere = async () => {
    await isOn(page, 'Analyse', 'Analyse', 'Back to Review');
    await expect(tab(page, 'Analyse')).toHaveAttribute('aria-current', 'page');
    await expect(button(page, 'Back to the game')).toBeVisible();
    await board.shows('rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR');
  };
  await isStillThere();
  await tab(page, 'Analyse').click();
  await isStillThere();
  await arrow(page).click();
  await isOn(page, 'Review', 'Play', 'Back to Your games');
});

test('where a sentence stands instead of the analysis board, the tab leads to the board', async ({
  page,
}) => {
  await readUnfinishedGame(page);
  for (const [game, sentence] of [
    ['nowhere', 'This game is not here'],
    ['g2', 'Not over yet'],
  ] as const) {
    await page.goto(`./#analysis/game/${game}/1`);
    await expect(page.getByRole('main')).toContainText(sentence);
    await isOn(page, 'Analyse', 'Analyse', 'Back to Review');
    await tab(page, 'Analyse').click();
    await isOn(page, 'Analyse', 'Analyse');
    await new ScreenBoard(page).shows(START);
  }
});

test('while somebody sets up a position, the arrow goes one step back, and the tab to the board', async ({
  page,
}) => {
  const { board } = await openWith(page, `${START} w KQkq - 0 1`);
  await board.play('e2e4 e7e5');
  const isOnBoard = async () => {
    await isOn(page, 'Analyse', 'Analyse');
    await expect(moves(page)).toHaveCount(2);
    await board.shows(opened);
  };
  const setUp = button(page, 'Set up position …');
  const done = button(page, 'Done');
  const canCastle = page.getByRole('checkbox');

  await setUp.click();
  await isOn(page, 'Set up position', 'Analyse', 'Back to Analyse');
  await done.click();
  await isOn(page, 'Set up position', 'Analyse', 'Back to the pieces');
  await expect(canCastle).toHaveCount(4);
  await arrow(page).click();
  await isOn(page, 'Set up position', 'Analyse', 'Back to Analyse');
  await expect(canCastle).toHaveCount(0);
  await arrow(page).click();
  await isOnBoard();

  // With a file, there is one step more. It does not matter that this one is no picture.
  const bringFile = async () => {
    await hand(page, 'paste', Buffer.from('no picture'));
    await isRead(page);
    await isOn(page, 'Position from a screenshot', 'Analyse', 'Back to Analyse');
  };
  await bringFile();
  await setUp.click();
  await isOn(page, 'Set up position', 'Analyse', 'Back to Position from a screenshot');
  await arrow(page).click();
  await isOn(page, 'Position from a screenshot', 'Analyse', 'Back to Analyse');
  await arrow(page).click();
  await isOnBoard();

  // The tab leads to the board from every step.
  for (const steps of [[setUp], [setUp, done], [bringFile], [bringFile, setUp, done]]) {
    for (const step of steps) await ('click' in step ? step.click() : step());
    await tab(page, 'Analyse').click();
    await isOnBoard();
  }
  // And none of those is on the way back.
  await page.evaluate(() => setTimeout(() => history.back()));
  await isCalled(page, 'Sources');
});

test('from everywhere, one click leads to every tab, and no more than two to what is behind it', async ({
  page,
}) => {
  await replaceEngine(page);
  await beginGame(page, sensible, 'white');
  const game = `Game against opponent ${sensible}`;
  const main = page.getByRole('main');
  const link = (name: string) => main.getByRole('link', { name });
  /** What the tab leads to, and what comes after one more click there. */
  const ways: [Tab, string, [Locator, string][]][] = [
    ['Start', 'Start', []],
    [
      'Practise',
      'Practise',
      [
        [link('Single puzzle'), 'Single puzzle'],
        [link('Long lines'), 'Calculation: Long lines'],
      ],
    ],
    // The game goes on there. Without one, there is a link to all games.
    ['Play', game, [[arrow(page), 'Your games']]],
    ['Analyse', 'Analyse', []],
    [
      'Profile',
      'Profile',
      [
        [link('Back up or read in your progress'), 'Progress'],
        [link('Sources and licences'), 'Sources'],
      ],
    ],
  ];
  for (const [name, first, behind] of ways) {
    await tab(page, name).click();
    await isCalled(page, first);
    for (const [next, its] of behind) {
      await next.click();
      await isCalled(page, its);
      // And from there, it is one click again.
      await tab(page, name).click();
      await isCalled(page, first);
    }
  }
});

test('from a game, a round and the test, the language is two clicks away, and no game is lost', async ({
  page,
}) => {
  await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  const changeLanguage = async (language: Spoken) => {
    await tab(page, 'Profile').click();
    await choose(page, language);
  };
  await changeLanguage('Deutsch');
  await tab(page, 'Play').click();
  await isCalled(page, `Partie gegen Gegner ${sensible}`);
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR');

  await servePuzzles(page, forTheTest);
  const counter = page.getByRole('banner');
  await page.goto('./#mixed');
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Nächste Aufgabe' }).click();
  await expect(counter).toContainText('2 von 10');
  await changeLanguage('English');
  // What is solved counts, but the next round begins anew, as it always does.
  await page.goto('./#mixed');
  await expect(counter).toContainText('1 of 10');

  await page.goto('./#test');
  await page.getByRole('button', { name: 'I know the rules' }).click();
  await answer(page, () => true);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(counter).toContainText('2 of 20');
  await changeLanguage('Deutsch');
  await page.goto('./#test');
  await expect(counter).toContainText('2 von 20');
});

test('in a narrow window, the tabs are at the bottom, where each has a drawing and its name', async ({
  page,
  browserName,
}) => {
  await page.goto('./#games');
  const bar = page.getByRole('banner');
  const tabs = page.getByRole('navigation');
  const links = tabs.getByRole('link');
  const box = async (one: Locator) => (await one.boundingBox())!;
  const isWide = async () => {
    const [{ height }, inside] = [await box(bar), await box(tabs)];
    expect(inside.y).toBeGreaterThan(0);
    expect(inside.y + inside.height).toBeLessThan(height);
    await expect(links.locator('svg').filter({ visible: true })).toHaveCount(0);
  };
  const isNarrow = async (width: number, height: number) => {
    const { height: high } = await box(tabs);
    expect(await box(tabs)).toEqual({ x: 0, y: height - high, width, height: high });
    for (const link of await links.all()) {
      expect((await box(link)).height).toBeGreaterThanOrEqual(44);
      const [drawing, name] = [await box(link.locator('svg')), await box(link.locator('span'))];
      expect(drawing.y + drawing.height).toBeLessThanOrEqual(name.y);
      expect(name.width).toBeGreaterThan(20);
    }
  };
  for (const [width, height, isIt] of [
    [1280, 720, isWide],
    [590, 758, isWide],
    [500, 758, isNarrow],
    [480, 640, isNarrow],
    [360, 608, isNarrow],
  ] as const) {
    await page.setViewportSize({ width, height });
    await isIt(width, height);
    if (width === 480) {
      // Together, they leave enough room for the board, which had all but 56 of it before.
      expect((await box(bar)).height + (await box(tabs)).height).toBeLessThanOrEqual(84);
    }
    // Wherever they are, the keyboard gets to all of them, one after the other.
    await arrow(page).focus();
    for (const name of tabNames.en) {
      await page.keyboard.press(tabKey(browserName));
      await expect(tab(page, name)).toBeFocused();
    }
  }
  await page.keyboard.press('Enter');
  await isCalled(page, 'Profile');
});

test('whatever scrolls past the tabs, nothing of it shows between them', async ({ page }) => {
  await servePuzzles(page);
  // Under the bar, there is text on one of these pages, and a board with its pieces on the other.
  for (const [address, ...scrolled] of [
    ['#practice', 130, 260],
    ['#puzzle', 70],
  ] as const) {
    await page.goto(`./${address}`);
    for (const [width, height] of [
      [1000, 300],
      [360, 500],
    ] as const) {
      await page.setViewportSize({ width, height });
      const bars = [page.getByRole('banner'), page.getByRole('navigation')];
      const [top, tabs] = await Promise.all(bars.map(async (bar) => (await bar.boundingBox())!));
      // Between the arrow and what comes next, and in a narrow window also above the drawings
      const empty = [{ x: 60, y: 0, width: 200, height: top!.height }];
      if (tabs!.y > top!.height) empty.push({ x: 0, y: tabs!.y, width, height: 2 });
      for (const far of scrolled) {
        // As soon as the page is long enough for that
        const goTo = () => page.evaluate((far) => (scrollTo(0, far), scrollY), far);
        await expect.poll(goTo).toBe(far);
        for (const area of empty) expect(await contrast(page, area), `${address}, ${far}`).toBe(1);
      }
    }
  }
});

test('the page stays where it is while the keyboard goes through the bar', async ({
  browserName,
  page,
}) => {
  await keep(page, [], longGames(30));
  // On the first of these pages, the window scrolls, and on the other one the body.
  for (const address of ['#sources', '#games']) {
    await page.goto(`./${address}`);
    for (const width of [1000, 360]) {
      await page.setViewportSize({ width, height: 640 });
      const scrollTo = (top?: number) =>
        page.evaluate((top) => {
          const { body, documentElement: root } = document;
          const scroller = getComputedStyle(body).overflowY === 'auto' ? body : root;
          if (top) scroller.scrollTop = top;
          return scroller.scrollTop;
        }, top);
      // As soon as the page is long enough for that
      await expect.poll(() => scrollTo(300)).toBe(300);
      await arrow(page).focus();
      for (const next of tabNames.en.map((name) => tab(page, name))) {
        await page.keyboard.press(tabKey(browserName));
        await expect(next).toBeFocused();
        expect(await scrollTo(), `${address}, ${width} wide`).toBe(300);
      }
    }
  }
});

test('with letters so large that the names have no room, the drawings stay, and so do the names for screen readers', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('./#games');
  await enlargeLetters(page);
  await hasTab(page, 'Play');
  for (const link of await page.getByRole('navigation').getByRole('link').all()) {
    await expect(link.locator('svg')).toBeInViewport({ ratio: 1 });
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await link.locator('span').boundingBox())!.width).toBeLessThanOrEqual(1);
  }
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('everything in the bar is large enough for it, wherever the tabs are', async ({ page }) => {
    await page.goto('./#games');
    const all = [arrow(page), ...tabNames.en.map((name) => tab(page, name))];
    for (const width of [1280, 590, 360]) {
      await page.setViewportSize({ width, height: 640 });
      for (const one of all) {
        await expect(one).toBeInViewport({ ratio: 1 });
        const { width, height } = (await one.boundingBox())!;
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

test('a scroll bar beside a long page does not move the tabs', async ({
  baseURL,
  browserName,
  playwright,
}) => {
  // On a Mac, WebKit only shows one while somebody scrolls, and in tests, Chromium shows none at all.
  test.skip(browserName !== 'chromium');
  const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const page = await browser.newPage({ baseURL: baseURL! });
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 590, height: 758 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    const places = async (address: string) => {
      await page.goto(`./${address}`);
      await expect(page.getByRole('main')).not.toBeEmpty();
      const width = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
      return {
        width,
        tabs: await Promise.all(tabNames.en.map((name) => tab(page, name).boundingBox())),
      };
    };
    const [short, long] = [await places('#read-in'), await places('#practice')];
    expect(short.width).toBe(0);
    expect(long.width).toBeGreaterThan(0);
    expect(long.tabs).toEqual(short.tabs);
  }
  await browser.close();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in the ${colorScheme}`, () => {
    test.use({ colorScheme });

    test('whatever the bar says is easy to read, wherever the tabs are', async ({ page }) => {
      await servePuzzles(page, forTheTest);
      await page.goto('./#mixed');
      const bar = page.getByRole('banner');
      const names = page.getByRole('navigation').getByRole('link').locator('span');
      await expect(names).toHaveCount(5);
      const counter = bar.getByText('1 of 10');
      await expect(counter).toBeVisible();
      for (const [width, height] of [
        [1280, 720],
        [360, 640],
      ] as const) {
        await page.setViewportSize({ width, height });
        for (const text of [counter, ...(await names.all())]) {
          const about = `${await text.textContent()}, ${width} pixels`;
          const size = await text.evaluate((one) => parseFloat(getComputedStyle(one).fontSize));
          expect.soft(size, about).toBeGreaterThanOrEqual(11);
          const area = (await text.boundingBox())!;
          expect.soft(await contrast(page, area), about).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    test('one can see which tab the page belongs to, wherever the tabs are', async ({ page }) => {
      await page.goto('./#games');
      for (const [width, by] of [
        [1280, 'backgroundColor'],
        [360, 'color'],
      ] as const) {
        await page.setViewportSize({ width, height: 640 });
        const looks = await Promise.all(
          tabNames.en.map((name) =>
            tab(page, name).evaluate((link, by) => {
              const style = getComputedStyle(link);
              return `${style.fontWeight}, ${style[by]}`;
            }, by),
          ),
        );
        const [current] = looks.splice(2, 1);
        // All others look the same, and nothing about this one is as it is there.
        expect(new Set(looks).size, `${width} wide: ${looks}`).toBe(1);
        const [weight, colour] = looks[0]!.split(/, (.*)/);
        expect(current).toMatch(/^600, /);
        expect(weight).toBe('400');
        expect(current).not.toContain(colour);
      }
    });

    test('the bar shows what the mouse is on, what it presses and what the keyboard has chosen, and its words stay easy to read', async ({
      page,
      browserName,
    }) => {
      await page.goto('./#games');
      const [back, other] = [arrow(page), tab(page, 'Profile')];
      /** Checks words or a drawing. */
      const isEasyToRead = async (words: Locator, about: string) => {
        const ratio = await contrast(page, (await words.boundingBox())!);
        expect.soft(ratio, about).toBeGreaterThanOrEqual(4.5);
      };
      for (const size of [
        { width: 1280, height: 720 },
        { width: 360, height: 640 },
      ]) {
        await page.setViewportSize(size);
        for (const [thing, words] of [
          [back, back.locator('svg')],
          [other, other.locator('span')],
        ] as const) {
          const { x, y, width, height } = (await thing.boundingBox())!;
          const name = await thing.textContent();
          const looks: number[] = [];
          const look = async (when: string) => {
            // Inside, where neither a name nor a drawing is
            looks.push(await brightness(page, { x: x + width / 2, y: y + 3 }));
            await isEasyToRead(words, `${name}, ${when}, ${size.width} wide`);
          };
          await page.mouse.move(0, 0);
          await look('at rest');
          await page.mouse.move(x + width / 2, y + height / 2);
          await look('under the mouse');
          await page.mouse.down();
          await look('pressed');
          // It lets go somewhere else, so that was no click.
          await page.mouse.move(0, 0);
          await page.mouse.up();
          expect.soft(new Set(looks).size, `${name}: ${looks}`).toBe(3);
        }
      }
      await tab(page, 'Start').focus();
      for (const thing of [tab(page, 'Practise'), tab(page, 'Play'), tab(page, 'Analyse')]) {
        await page.keyboard.press(tabKey(browserName));
        await expect(thing).toBeFocused();
        const { x, y, width } = (await thing.boundingBox())!;
        const ring = { x: x + width / 2, y: y - 2, width: 4, height: 6 };
        expect.soft(await contrast(page, ring)).toBeGreaterThanOrEqual(3);
      }
    });
  });
}
