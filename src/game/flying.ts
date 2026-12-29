/** Nobody can read what goes past them faster than so many windows per second. */
const READABLE = 3;

/** For how long the app looks how fast that is, in milliseconds. A few frames alone tell too little. */
const LOOK = 100;

/**
 * Waits until somebody goes through a list slowly enough to read it. Whoever looks for something far
 * away flies past all that comes before. In the Mac app, rows that appear only for them would take
 * about 30 MB.
 */
export async function untilSlower(
  scroller: Pick<Element, 'scrollTop' | 'clientHeight'>,
  signal: AbortSignal,
): Promise<void> {
  let isFlying = true;
  while (isFlying && !signal.aborted) {
    const [begin, from] = [performance.now(), scroller.scrollTop];
    await new Promise((goOn) => setTimeout(goOn, LOOK));
    const seconds = (performance.now() - begin) / 1000;
    const windows = Math.abs(scroller.scrollTop - from) / scroller.clientHeight;
    isFlying = windows / seconds > READABLE;
  }
}
