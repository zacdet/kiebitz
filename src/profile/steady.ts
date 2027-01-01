import { scrollerOf } from '../page';

/**
 * What stands below this element stays where it is in the window while the element gets higher or
 * lower, as long as somebody is looking at it. So nobody clicks beside a row that has just moved. After
 * a click in the element itself, the player wants to see what comes there, and the page stays.
 */
export function steady(element: HTMLElement): () => void {
  const scroller = scrollerOf(element) as HTMLElement;
  let height = element.offsetHeight;
  /** How far down somebody was. Once the page is too short for that, the browser goes up by itself. */
  let top = scroller.scrollTop;
  let isWanted = false;

  const want = () => {
    isWanted = true;
    // By then, whatever the click has changed at once is there.
    requestAnimationFrame(() => requestAnimationFrame(() => (isWanted = false)));
  };

  const remember = () => {
    // If the height is another one, nobody has scrolled: that was the browser, and it comes up below.
    if (element.offsetHeight === height) top = scroller.scrollTop;
  };

  const watch = new ResizeObserver(() => {
    const change = element.offsetHeight - height;
    height += change;
    const wasAt = element.getBoundingClientRect().bottom + scroller.scrollTop - top - change;
    // At the very top, it is that which somebody is looking at.
    if (change && !isWanted && top > 0 && wasAt <= innerHeight) scroller.scrollTop = top + change;
    remember();
  });
  watch.observe(element);
  element.addEventListener('click', want);
  // Whichever part of the page scrolls, the window hears of it.
  addEventListener('scroll', remember, { capture: true, passive: true });
  // Some browsers do the same on their own, and then it would be twice as far.
  scroller.style.overflowAnchor = 'none';
  return () => {
    watch.disconnect();
    element.removeEventListener('click', want);
    removeEventListener('scroll', remember, { capture: true });
    scroller.style.overflowAnchor = '';
  };
}
