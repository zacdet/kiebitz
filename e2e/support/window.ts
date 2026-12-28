import { expect, type Page } from '@playwright/test';

/** A style for the page. Of the fonts that are common, these two need the most room. */
export const wideLetters = ":root { font-family: 'DejaVu Sans', Verdana, sans-serif }";

/**
 * Sets letters that are about as wide as on most phones. The system's own font would not do: on
 * Linux it is much wider than on a Mac, so a test would not check the same everywhere.
 */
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

/**
 * Checks a page on a phone for whoever has set letters twice as large: nobody has to scroll it
 * sideways, every button and every link is in reach, and nothing lies on anything else.
 */
export async function largeLettersFit(page: Page): Promise<void> {
  // High enough for any page, because in some browsers a scroll bar takes from the width
  await page.setViewportSize({ width: 360, height: 2000 });
  const shrinkAgain = await enlargeLetters(page);
  await expect(async () => expect(await page.evaluate(misplaced)).toEqual([])).toPass({
    timeout: 2_000,
  });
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
 * What sticks out of the window, what lies on something else, and which button is out of reach. The
 * browser does not count what sticks out on the left: nobody gets there, not even by scrolling. The
 * board is one picture.
 */
function misplaced(): string[] {
  const { scrollWidth, clientWidth } = document.documentElement;
  const found: string[] = [];
  if (scrollWidth > clientWidth) found.push(`${scrollWidth - clientWidth} pixels too wide`);

  const things: { node: Node; name: string; boxes: DOMRect[] }[] = [];
  for (const node of document.querySelectorAll('button, a, summary')) {
    if (node.closest('.frame')) continue;
    const name = node.ariaLabel ?? node.textContent!.trim();
    things.push({ node, name, boxes: [...node.getClientRects()] });
  }
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const name = node.textContent!.trim();
    if (!name || node.parentElement!.closest('.frame')) continue;
    range.selectNodeContents(node);
    things.push({ node, name, boxes: [...range.getClientRects()] });
  }
  for (const [i, one] of things.entries()) {
    if (one.boxes.some(({ left, right }) => left < -0.5 || right > clientWidth + 0.5)) {
      found.push(`${one.name} sticks out`);
    }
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
  for (const { node, name, boxes } of things) {
    if (!(node instanceof Element) || boxes.length === 0) continue;
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    const { left, top, width, height } = node.getClientRects()[0]!;
    const there = document.elementFromPoint(left + width / 2, top + height / 2);
    if (!node.contains(there)) found.push(`${name} is out of reach`);
  }
  scrollTo({ top: before, behavior: 'instant' });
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
 * Checks whatever page this is, in any of these windows and with large letters: every button is in
 * reach, and nothing sticks out or lies on anything else. Only without a board may it be so long that
 * one has to scroll.
 */
export async function pageFits(page: Page): Promise<void> {
  await inEveryWindow(page, async () => {
    if ((await page.locator('cg-board').count()) > 0) await nothingOutside(page);
    expect(await page.evaluate(misplaced)).toEqual([]);
  });
  await largeLettersFit(page);
}
