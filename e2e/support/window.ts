import { expect, type Locator, type Page } from '@playwright/test';
import { otherLanguage, speak } from './language';
import { oldLook } from './old-look';

/** Sets letters that are about as wide as on most phones. Those that every test has are wider. */
export async function usePhoneLetters(page: Page): Promise<void> {
  await page.addStyleTag({ content: ":root { font-family: Arial, 'Liberation Sans' }" });
  const width = await page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d')!;
    context.font = `100px ${getComputedStyle(document.body).fontFamily}`;
    return context.measureText('mmmmmmmmmm').width;
  });
  // The same in both of them. Without either, the browser silently takes another font.
  expect(width).toBeCloseTo(833, 0);
}

/**
 * In these windows, a page with a board and a list has to fit. They are those of
 * `e2e/board-width.spec.ts`, but the smallest one is as high as the page has to be.
 */
export const tenWindows = [
  { width: 360, height: 640 },
  { width: 480, height: 640 },
  { width: 496, height: 720 },
  { width: 500, height: 758 },
  { width: 590, height: 758 },
  { width: 800, height: 758 },
  { width: 800, height: 960 },
  { width: 1000, height: 668 },
  { width: 1280, height: 688 },
  { width: 1470, height: 891 },
];

/** What gets the keyboard to the next link or button. Only on a Mac, WebKit wants another key as well. */
export const tabKey = (browser: string) =>
  browser === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';

/** From the next page on, the browser says that the website was opened from the Dock. */
export async function putIntoDock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      matchMedia(query === '(display-mode: standalone)' ? 'all' : query);
  });
}

/** How far the page goes on beyond the window, at the right and at the bottom. */
const outside = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    return [scrollWidth - clientWidth, scrollHeight - clientHeight] as const;
  });

/** Checks that nothing lies outside the window, so that nobody has to scroll. */
export async function nothingOutside(page: Page): Promise<void> {
  expect(await outside(page)).toEqual([0, 0]);
}

/** Checks the same for a page that may be longer than the window, but never wider. */
export async function nothingBeside(page: Page): Promise<void> {
  expect((await outside(page))[0]).toBe(0);
}

/** The boards that somebody sees on the page. While a demo is there, the one behind it is hidden. */
const boardsOn = (page: Page) => page.locator('cg-board').filter({ visible: true });

/**
 * Checks the same for a page that is called as in `old-look.ts`. In a window so narrow that the tabs
 * are at its bottom, there are two exceptions. Whoever compares a position with its picture has to
 * scroll there. And as long as a page has its old look, the tabs may leave it too little room, but
 * only where the smallest board of all would not be enough either.
 */
export async function allInSight(page: Page, place: string): Promise<void> {
  const [right, bottom] = await outside(page);
  if (page.viewportSize()!.width < 560 && right === 0) {
    if (place === '#analysis, a picture') return;
    const boards = boardsOn(page);
    const width = (await boards.count()) > 0 ? (await boards.first().boundingBox())!.width : 320;
    if (oldLook.has(place) && bottom > width - 320) return;
  }
  expect([right, bottom]).toEqual([0, 0]);
}

/** Checks that nothing sticks out or lies on anything else, and that no button is out of reach. */
async function nothingMisplaced(page: Page): Promise<void> {
  expect(await page.evaluate(misplaced)).toEqual([]);
}

/** Checks a page on a phone for whoever has set letters twice as large, and something else there. */
export async function largeLettersFit(page: Page, also?: () => Promise<void>): Promise<void> {
  // High enough for any page, because in some browsers a scroll bar takes from the width
  await page.setViewportSize({ width: 360, height: 2000 });
  const shrinkAgain = await enlargeLetters(page);
  await expect(async () => {
    await nothingMisplaced(page);
    await also?.();
  }).toPass({ timeout: 2_000 });
  await shrinkAgain();
}

/**
 * Sets letters that many times as large, in Chromium the way a player does it: in the browser
 * itself. Returns the way back.
 */
export async function enlargeLetters(page: Page, times = 2): Promise<() => Promise<void>> {
  const size = 16 * times;
  const letters = page.locator('html');
  const context = page.context();
  if (context.browser()?.browserType().name() === 'chromium') {
    const session = await context.newCDPSession(page);
    await session.send('Page.setFontSizes', { fontSizes: { standard: size } });
    await expect(letters).toHaveCSS('font-size', `${size}px`);
    return () => session.detach();
  }
  // Conditions in the styles that compare the window with the letters do not notice this.
  const style = await page.addStyleTag({ content: `:root { font-size: ${size}px }` });
  await expect(letters).toHaveCSS('font-size', `${size}px`);
  return () => style.evaluate((element) => (element as HTMLElement).remove());
}

/**
 * What sticks out of the page, what lies on something else, and which buttons and links are out of
 * reach. The browser does not count what sticks out on the left or above: nobody gets there, not even
 * by scrolling.
 */
function misplaced(): string[] {
  // Some parts of the page scroll on their own. As long as this takes, all of them are at their
  // beginning, and so is the page.
  const { body, documentElement: root } = document;
  const parts = [root, ...document.querySelectorAll('body, main *')];
  const scrolled = parts.map((part) => part.scrollTop);
  for (const part of parts) part.scrollTop = 0;
  // Nothing lies around the body. So whatever that hides is only further down.
  const scrolling = parts.filter(
    (part) => part !== body && /auto|scroll/.test(getComputedStyle(part).overflowY),
  );
  /** What one sees of a box. Whatever such a part hides lies behind other things. */
  const visible = (node: Node, { left, right, top, bottom }: DOMRect) => {
    for (const part of scrolling) {
      if (part === node || !part.contains(node)) continue;
      const edge = part.getBoundingClientRect();
      top = Math.max(top, edge.top);
      bottom = Math.min(bottom, edge.bottom);
    }
    return { left, right, top, bottom };
  };

  // Where the body scrolls instead of the window, nothing makes the window too narrow.
  const scroller = getComputedStyle(body).overflowY === 'auto' ? body : root;
  const { scrollWidth, clientWidth } = scroller;
  const found: string[] = [];
  if (scrollWidth > clientWidth) found.push(`${scrollWidth - clientWidth} pixels too wide`);

  // The board is one picture. Some buttons only keep their place until somebody needs them, and some
  // texts are only there for screen readers.
  const counts = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return (
      !element.closest('.frame') &&
      element.checkVisibility({ visibilityProperty: true }) &&
      !(width <= 1 && height <= 1)
    );
  };
  const range = document.createRange();
  const boxesOf = (node: Node) => {
    if (node instanceof Element) return [...node.getClientRects()];
    range.selectNodeContents(node);
    return [...range.getClientRects()];
  };
  // The tabs of a narrow window stand at its bottom.
  const isAtBottom = (node: Node) => {
    const bar = (node instanceof Element ? node : node.parentElement!).closest('nav');
    return !!bar && getComputedStyle(bar).position === 'fixed';
  };
  const things: { node: Node; name: string; boxes: ReturnType<typeof visible>[] }[] = [];
  const add = (node: Node, name: string) => {
    const boxes = boxesOf(node);
    // They stay where they are, even if a scroll bar covers a little of the last one.
    const width = node instanceof Element && isAtBottom(node) ? innerWidth : clientWidth;
    const sticksOut = ({ left, right, top }: DOMRect) =>
      left < -0.5 || right > width + 0.5 || top < -0.5;
    if (boxes.some(sticksOut)) found.push(`${name} sticks out`);
    things.push({ node, name, boxes: boxes.map((box) => visible(node, box)) });
  };
  for (const node of document.querySelectorAll('button, a, summary')) {
    if (counts(node)) add(node, node.ariaLabel ?? node.textContent!.trim());
  }
  const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const name = node.textContent!.trim();
    if (name && counts(node.parentElement!)) add(node, name);
  }
  type Thing = (typeof things)[number];
  const compare = (one: Thing, other: Thing) => {
    if (one.node.contains(other.node) || other.node.contains(one.node)) return;
    const share = one.boxes.some((a) =>
      other.boxes.some(
        (b) =>
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2,
      ),
    );
    if (share) found.push(`${one.name} and ${other.name} lie on each other`);
  };

  // They cover whatever goes on there. Only the end of the page has to be above them.
  const bar = things.filter(({ node }) => isAtBottom(node));
  const page = things.filter(({ node }) => !isAtBottom(node));
  for (const some of [bar, page]) {
    for (const [i, one] of some.entries()) {
      for (const other of some.slice(i + 1)) compare(one, other);
    }
  }
  scroller.scrollTop = scroller.scrollHeight;
  for (const { node, name } of page) {
    const thing = { node, name, boxes: boxesOf(node).map((box) => visible(node, box)) };
    for (const one of bar) compare(one, thing);
  }

  // This comes last, because it scrolls. On a phone, a board may stay in sight meanwhile, and leave
  // only the lower part of the window to everything else.
  for (const { node, name } of things) {
    if (!(node instanceof Element)) continue;
    const isInReach = (['center', 'end'] as const).some((block) => {
      node.scrollIntoView({ block });
      const { left, top, width, height } = node.getClientRects()[0]!;
      return node.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    });
    if (!isInReach) found.push(`${name} is out of reach`);
  }
  for (const [i, part] of parts.entries()) part.scrollTop = scrolled[i]!;
  return found;
}

/** Checks that somebody sees all of a text: it is in the window, and nothing lies on any part of it. */
export async function isInSight(text: Locator): Promise<void> {
  await expect(async () => {
    const hidden = await text.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const lines = [...range.getClientRects()];
      const seen = ({ left, right, top, bottom }: DOMRect) =>
        [left + 1, (left + right) / 2, right - 1].every((x) =>
          [top + 1, bottom - 1].every((y) => element.contains(document.elementFromPoint(x, y))),
        );
      return lines.length ? lines.filter((line) => !seen(line)).length : 'all of it';
    });
    expect(hidden, 'lines that nobody sees').toBe(0);
  }).toPass({ timeout: 2_000 });
}

/** Checks something in all kinds of low and narrow windows. */
async function inEveryWindow(page: Page, check: () => Promise<void>): Promise<void> {
  for (const [width, height] of [
    [1280, 720],
    [1280, 660],
    [1280, 600],
    [480, 640],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(check, `${width} x ${height} pixels`).toPass({ timeout: 2_000 });
  }
}

/** Checks that nobody has to scroll on this page in any of these windows. */
export const everythingFits = (page: Page, place: string): Promise<void> =>
  inEveryWindow(page, () => allInSight(page, place));

/**
 * Checks a page in all of these windows and with large letters, first in its own language and then in
 * the other one, in which it stays. Nothing may be misplaced, and where there is a board, nobody has
 * to scroll. If there is something else to check, it has to be right in all of them as well.
 */
export async function everythingInReach(
  page: Page,
  place: string,
  also?: () => Promise<void>,
): Promise<void> {
  const fits = async () => {
    await inEveryWindow(page, async () => {
      if ((await boardsOn(page).count()) > 0) await allInSight(page, place);
      await nothingMisplaced(page);
      await also?.();
    });
    await largeLettersFit(page, also);
  };
  await fits();
  await speak(page, await otherLanguage(page));
  await fits();
}

/** The line with this number in a long list, counted from 1. Only those near the window are there. */
export const lineOf = (page: Page, number: number): Locator =>
  page.locator(`[role=listitem][aria-posinset="${number}"]`);

/**
 * Goes to the end of a long list, again and again until one sees this line. Where the last ones are
 * higher than most of the others, the end is further down once they are there.
 */
export async function goOnTo(page: Page, number: number): Promise<void> {
  await expect(async () => {
    await page.keyboard.press('End');
    await expect(lineOf(page, number)).toBeInViewport({ timeout: 100 });
    // Otherwise it waits longer after every try, and most of the time would go into that.
  }).toPass({ intervals: [50], timeout: 15_000 });
}

/**
 * Goes back as the button of the browser does. When a page has added a place to the history without a
 * click, that one passes over where the page was before, and `page.goBack` does not. This has to ask
 * Chromium, because Playwright cannot. It only lets go of the button: pressing it would count as a
 * click.
 */
export async function pressBack(page: Page, browser: string): Promise<void> {
  if (browser !== 'chromium') return void (await page.goBack());
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    button: 'back',
    clickCount: 1,
    x: 0,
    y: 0,
  });
  await session.detach();
}

/**
 * Checks that all of this page fits, also with larger letters. Returns where each of these things is
 * in a wide window and on a phone.
 */
export async function placesOf(page: Page, place: string, things: Locator) {
  await everythingFits(page, place);
  await largeLettersFit(page);
  return placesOnPage(page, things);
}

/** The same on a page that is higher than the window, so nobody expects all of it to fit. */
export async function placesOnPage(page: Page, things: Locator) {
  const places: Awaited<ReturnType<Locator['boundingBox']>>[][] = [];
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    // A large board becomes smaller in the first frame.
    await page.evaluate(() => new Promise(requestAnimationFrame));
    for (const [i, thing] of (await things.all()).entries()) {
      (places[i] ??= []).push(await thing.boundingBox());
    }
  }
  return places;
}
