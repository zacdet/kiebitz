import { expect, type Page } from '@playwright/test';

/**
 * Checks what goes for every page, by day and by night. Only before a game, there
 * are two buttons in colour, and Enter clicks on none of them. Whoever expects that gives their names.
 */
export async function looksRight(page: Page, mainButtons: string[] = []): Promise<void> {
  const allowed = mainButtons.length
    ? [
        `several buttons in colour: ${mainButtons.join(', ')}`,
        `Enter clicks on “” instead of “${mainButtons.join(', ')}”`,
      ]
    : [];
  // Under the mouse, a button has another colour, and it may still be where the last click was.
  await page.mouse.move(0, 0);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    // Some colours take a moment to change.
    await expect(async () => {
      expect(await page.evaluate(wrongLook), colorScheme).toEqual(allowed);
    }).toPass({ timeout: 2_000 });
  }
  await page.emulateMedia({ colorScheme: null });
}

/**
 * Runs in the page: which texts are too pale or too small, whether there is more than one button in
 * colour, and whether Enter does something else than a click on it. What does nothing at the moment
 * may be pale, and what is on the squares of a board does not count.
 */
export function wrongLook(): string[] {
  const found: string[] = [];
  const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  const paint = (colour: string, strength: number) => {
    canvas.globalAlpha = strength;
    canvas.fillStyle = colour;
    canvas.fillRect(0, 0, 1, 1);
  };
  const luminance = () => {
    const [red, green, blue] = [...canvas.getImageData(0, 0, 1, 1).data].map((part) => {
      const share = part / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  };
  /** The contrast of a text to all that lies behind it, from 1 to 21, as the rules of the web have it. */
  const contrast = (element: Element) => {
    const around: Element[] = [];
    for (let one: Element | null = element; one; one = one.parentElement) around.unshift(one);
    let strength = 1;
    paint('white', 1);
    for (const one of around) {
      const { backgroundColor, opacity } = getComputedStyle(one);
      strength *= Number(opacity);
      paint(backgroundColor, strength);
    }
    const ground = luminance();
    paint(getComputedStyle(element).color, strength);
    const [dark, light] = [ground, luminance()].sort((a, b) => a - b);
    return (light! + 0.05) / (dark! + 0.05);
  };

  const isThere = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    // Some texts are only there for screen readers.
    return element.checkVisibility({ visibilityProperty: true }) && width > 1 && height > 1;
  };
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const text = node.textContent!.trim();
    const element = node.parentElement!;
    if (!text || !isThere(element)) continue;
    if (element.closest('.frame, .rank, .trail, :disabled, [aria-disabled=true]')) continue;
    const size = parseFloat(getComputedStyle(element).fontSize);
    if (size < 11) found.push(`${text}: ${size} pixels`);
    const its = contrast(element);
    if (its < 4.5) found.push(`${text}: a contrast of ${its.toFixed(2)}`);
  }

  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.background = 'var(--accent)';
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const inColour = [...document.querySelectorAll<HTMLElement>('a, button')].filter(
    (one) => isThere(one) && getComputedStyle(one).backgroundColor === accent,
  );
  const names = (all: Element[]) => all.map((one) => one.textContent!.trim()).join(', ');
  if (inColour.length > 1) found.push(`several buttons in colour: ${names(inColour)}`);

  // Nothing is chosen, and whatever Enter clicks on does not get to know about it.
  (document.activeElement as HTMLElement | null)?.blur();
  const clicked: Element[] = [];
  const listen = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    clicked.push(event.target as Element);
  };
  addEventListener('click', listen, true);
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
  );
  removeEventListener('click', listen, true);
  const able = inColour.filter((one) => !one.matches(':disabled, [aria-disabled=true]'));
  if (clicked.length !== able.length || clicked.some((one, i) => one !== able[i])) {
    found.push(`Enter clicks on “${names(clicked)}” instead of “${names(able)}”`);
  }
  return found;
}

/**
 * Runs in the page: which links, buttons and fields are too small for a finger. What counts is where
 * it can touch them, and not how large they look.
 */
export function tooSmallForFingers(): string[] {
  if (!matchMedia('(pointer: coarse)').matches) return ['There is no finger'];
  const found: string[] = [];
  for (const one of document.querySelectorAll('main :is(a, button, input, select, summary)')) {
    if (!one.checkVisibility({ visibilityProperty: true }) || one.closest('.frame')) continue;
    // A tap on its text does the same.
    const target = one.closest('label') ?? one;
    // 44 pixels in both directions. The browser only knows whole ones, so there may be one too few.
    const isLargeEnough = (block: 'center' | 'end') => {
      target.scrollIntoView({ block });
      const { x, y, width, height } = target.getBoundingClientRect();
      const [middle, centre] = [x + width / 2, y + height / 2];
      return [
        [0, -21],
        [0, 21],
        [-21, 0],
        [21, 0],
      ].every(([dx, dy]) => target.contains(document.elementFromPoint(middle + dx!, centre + dy!)));
    };
    // Where a board stays in sight, it lies on the middle of the window.
    if (isLargeEnough('center') || isLargeEnough('end')) continue;
    const { width, height } = target.getBoundingClientRect();
    found.push(`${target.textContent!.trim()}: ${width} x ${height}`);
  }
  return found;
}
