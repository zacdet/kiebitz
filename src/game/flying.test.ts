import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { untilSlower } from './flying';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Somebody goes through a list in a window of 1,000 pixels, at so many pixels per second. */
class Going {
  readonly clientHeight = 1000;
  scrollTop = 1_000_000;
  private readonly aborting = new AbortController();
  isOver = false;

  constructor(public speed: number) {
    setInterval(() => (this.scrollTop += this.speed / 100), 10);
    void untilSlower(this, this.aborting.signal).then(() => (this.isOver = true));
  }

  goAway() {
    this.aborting.abort();
  }
}

test.each([0, 2000, -2000])('at %i pixels per second, nobody has to wait', async (speed) => {
  const going = new Going(speed);
  await vi.advanceTimersByTimeAsync(100);
  expect(going.isOver).toBe(true);
});

test.each([4000, -4000])('at %i, they wait until they are slower', async (speed) => {
  const going = new Going(speed);
  await vi.advanceTimersByTimeAsync(3000);
  expect(going.isOver).toBe(false);
  going.speed = 0;
  // At worst, that happens in the middle of a look.
  await vi.advanceTimersByTimeAsync(200);
  expect(going.isOver).toBe(true);
});

test('when nobody waits any more, that is over', async () => {
  const going = new Going(4000);
  await vi.advanceTimersByTimeAsync(3000);
  going.goAway();
  await vi.advanceTimersByTimeAsync(100);
  expect(going.isOver).toBe(true);
});
