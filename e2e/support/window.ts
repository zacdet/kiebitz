import { expect, type Locator, type Page } from '@playwright/test';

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

/** From the next page on, the browser says that the website was opened from the Dock. */
export async function putIntoDock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      matchMedia(query === '(display-mode: standalone)' ? 'all' : query);
  });
}

/** Checks that nothing lies outside the window, so that nobody has to scroll. */
export async function nothingOutside(page: Page): Promise<void> {
  const outside = await page.evaluate(() => {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    return [scrollWidth - clientWidth, scrollHeight - clientHeight];
  });
  expect(outside).toEqual([0, 0]);
}

/** Checks that nothing sticks out or lies on anything else, and that no button is out of reach. */
async function nothingMisplaced(page: Page): Promise<void> {
  expect(await page.evaluate(misplaced)).toEqual([]);
}

/** Checks a page on a phone for whoever has set letters twice as large. */
export async function largeLettersFit(page: Page): Promise<void> {
  // High enough for any page, because in some browsers a scroll bar takes from the width
  await page.setViewportSize({ width: 360, height: 2000 });
  const shrinkAgain = await enlargeLetters(page);
  await expect(() => nothingMisplaced(page)).toPass({ timeout: 2_000 });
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
  // beginning.
  const parts = [...document.querySelectorAll('body, main *')];
  const scrolled = parts.map((part) => part.scrollTop);
  for (const part of parts) part.scrollTop = 0;
  // Nothing lies around the body. So whatever that hides is only further down.
  const scrolling = parts.filter(
    (part) => part !== document.body && /auto|scroll/.test(getComputedStyle(part).overflowY),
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
  const { body, documentElement: root } = document;
  const { scrollWidth, clientWidth } = getComputedStyle(body).overflowY === 'auto' ? body : root;
  const found: string[] = [];
  if (scrollWidth > clientWidth) found.push(`${scrollWidth - clientWidth} pixels too wide`);

  // The board is one picture. And some buttons only keep their place until somebody needs them.
  const counts = (element: Element) =>
    !element.closest('.frame') && element.checkVisibility({ visibilityProperty: true });
  const things: { node: Node; name: string; boxes: ReturnType<typeof visible>[] }[] = [];
  const add = (node: Node, name: string, boxes: DOMRectList) => {
    const sticksOut = ({ left, right, top }: DOMRect) =>
      left < -0.5 || right > clientWidth + 0.5 || top + scrollY < -0.5;
    if ([...boxes].some(sticksOut)) found.push(`${name} sticks out`);
    things.push({ node, name, boxes: [...boxes].map((box) => visible(node, box)) });
  };
  for (const node of document.querySelectorAll('button, a, summary')) {
    if (counts(node)) add(node, node.ariaLabel ?? node.textContent!.trim(), node.getClientRects());
  }
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const name = node.textContent!.trim();
    if (!name || !counts(node.parentElement!)) continue;
    range.selectNodeContents(node);
    add(node, name, range.getClientRects());
  }
  for (const [i, one] of things.entries()) {
    for (const other of things.slice(i + 1)) {
      if (one.node.contains(other.node) || other.node.contains(one.node)) continue;
      const share = one.boxes.some((a) =>
        other.boxes.some(
          (b) =>
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2,
        ),
      );
      if (share) found.push(`${one.name} and ${other.name} lie on each other`);
    }
  }

  // This comes last, because it scrolls.
  const before = scrollY;
  for (const { node, name } of things) {
    if (!(node instanceof Element)) continue;
    node.scrollIntoView({ block: 'center' });
    const { left, top, width, height } = node.getClientRects()[0]!;
    const there = document.elementFromPoint(left + width / 2, top + height / 2);
    if (!node.contains(there)) found.push(`${name} is out of reach`);
  }
  scrollTo(0, before);
  for (const [i, part] of parts.entries()) part.scrollTop = scrolled[i]!;
  return found;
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

/** Checks that nobody has to scroll in any of these windows. */
export const everythingFits = (page: Page): Promise<void> =>
  inEveryWindow(page, () => nothingOutside(page));

/**
 * Checks a page in all of these windows and with large letters, first in its own language and then in
 * the other one, in which it stays. Nothing may be misplaced, and where there is a board, nobody has
 * to scroll.
 */
export async function everythingInReach(page: Page): Promise<void> {
  const boards = page.locator('cg-board').filter({ visible: true });
  const fits = async () => {
    await inEveryWindow(page, async () => {
      if ((await boards.count()) > 0) await nothingOutside(page);
      await nothingMisplaced(page);
    });
    await largeLettersFit(page);
  };
  await fits();
  await page.getByRole('button', { name: /^(Deutsch|English)$/ }).click();
  await fits();
}

/** The line with this number in a long list, counted from 1. Only those near the window are there. */
export const lineOf = (page: Page, number: number): Locator =>
  page.locator(`[role=listitem][aria-posinset="${number}"]`);

/** Goes to the end of a long list, again and again until this line is there. */
export async function goOnTo(page: Page, number: number): Promise<void> {
  await expect(async () => {
    await page.keyboard.press('End');
    await expect(lineOf(page, number)).toBeVisible({ timeout: 100 });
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
 * Checks that all of the page fits, also with larger letters. Returns where each of these things is
 * in a wide window and on a phone.
 */
export async function placesOf(page: Page, things: Locator) {
  await everythingFits(page);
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
