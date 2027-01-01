import { scrollerOf } from '../page';

/**
 * What stands below this element stays where it is in the window while the element gets higher or
 * lower, as long as somebody is looking at it. So nobody clicks beside a row that has just moved. After
 * a click in the element itself, the player wants to see what comes there, and the page stays.
 */
export function steady(element: HTMLElement): () => void {
  const scroller = scrollerOf(element) as HTMLElement;
  let height = element.offsetHeight;
  let isWanted = false;

  const want = () => {
    isWanted = true;
    // By then, whatever the click has changed at once is there.
    requestAnimationFrame(() => requestAnimationFrame(() => (isWanted = false)));
  };

  const watch = new ResizeObserver(() => {
    const change = element.offsetHeight - height;
    height += change;
    const wasAt = element.getBoundingClientRect().bottom - change;
    // At the very top, it is that which somebody is looking at.
    if (isWanted || scroller.scrollTop === 0 || wasAt > innerHeight) return;
    scroller.scrollTop += change;
  });
  watch.observe(element);
  element.addEventListener('click', want);
  // Some browsers do the same on their own, and then it would be twice as far.
  scroller.style.overflowAnchor = 'none';
  return () => {
    watch.disconnect();
    element.removeEventListener('click', want);
    scroller.style.overflowAnchor = '';
  };
}
