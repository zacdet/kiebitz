import { pagesBegun } from '../page';

/** What the keyboard may have chosen, so that Enter belongs to it. */
const TAKES_KEYS = 'a, button, input, select, summary, textarea, [contenteditable], [tabindex]';

/** So long after a key, the same one may still be meant for the page before, in milliseconds. */
const IN_A_ROW = 500;

/** The last Enter, and how many pages had begun by then. */
let last = { time: -Infinity, pages: 0 };

/**
 * Whether it is the second one in a row, and the first one has already brought another page. As with
 * the second click of a double click, that page needs a key of its own.
 */
function isRest({ timeStamp }: KeyboardEvent): boolean {
  const before = last;
  last = { time: timeStamp, pages: pagesBegun() };
  return last.pages > before.pages && timeStamp - before.time < IN_A_ROW;
}

/** What there is in the middle of an element, if that is inside of the window. */
function inMiddleOf(element: Element): Element | null {
  const { x, y, width, height } = element.getBoundingClientRect();
  return document.elementFromPoint(x + width / 2, y + height / 2);
}

/** Whether somebody can see it: nothing hides it or lies on it, and it is inside of the window. */
const isInSight = (element: Element) => element.contains(inMiddleOf(element));

/** Whether somebody would see it if they scrolled there: only the bar or the tabs lie on it. */
function isFurtherOn(element: Element): boolean {
  if (!element.checkVisibility({ visibilityProperty: true })) return false;
  const there = inMiddleOf(element);
  return !there || !!there.closest('header, nav');
}

/**
 * Enter does what a click on the main button does. That is only clear where the page has exactly one,
 * and only if it is in sight. Whatever else is chosen or open comes first, and a key that somebody
 * holds down must not lead through one page after the other.
 */
export function pressMain(event: KeyboardEvent): void {
  // On the main button itself, the browser would click again and again as long as the key is down.
  if (event.key === 'Enter' && event.repeat && document.activeElement?.matches('[data-main]')) {
    event.preventDefault();
  }
  if (event.key !== 'Enter' || event.repeat || event.defaultPrevented || event.isComposing) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const isMeantForLast = isRest(event);
  if (document.activeElement?.matches(TAKES_KEYS)) return;
  // Every main button asks, also one that is hidden. After this, the others leave the key alone.
  if (isMeantForLast) return event.preventDefault();
  // On a hidden part of the page, such as the puzzle behind its example, a question can wait.
  const questions = [...document.querySelectorAll('dialog[open], [role=dialog]')];
  if (questions.some((question) => question.getClientRects().length > 0)) return;
  const all = [...document.querySelectorAll<HTMLElement>('[data-main]')];
  const [main, another] = all.filter((one) => isInSight(one) || isFurtherOn(one));
  if (!main || another || !isInSight(main) || main.matches(':disabled, [aria-disabled=true]'))
    return;
  event.preventDefault();
  main.click();
}

/**
 * Some browsers go on to take a link in the bar, a button or a checkbox for chosen after a click with
 * the mouse, and others do not. The page is what counts then, so Enter belongs to its main button. Only
 * pages with the new look have one, so on any other, a button may stay chosen. In a long list, it does
 * as well: there, the body scrolls, and keys such as End only reach it from something inside.
 */
export function letGo({ detail, target }: MouseEvent): void {
  const { activeElement: chosen } = document;
  // A key that clicks counts as 0. Whoever uses the keyboard goes on from there.
  const isOfPage = 'header a, .look:not(.long-list) :is(button, [type=checkbox])';
  if (detail === 0 || !chosen?.matches(isOfPage)) return;
  if (chosen.contains(target as Node)) (chosen as HTMLElement).blur();
}
