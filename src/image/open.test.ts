import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { writePng } from '../../scripts/png';
import { openPicture } from './open';
import { named, open, pathOf } from './screenshots.test-support';

test('a screenshot has the same points as with another program', async () => {
  for (const name of ['first/light-1', 'first/black-3']) {
    const picture = (await openPicture(new Blob([readFileSync(pathOf(named(name)))])))!;
    const { width, height, data } = open(named(name));
    expect([picture.width, picture.height], name).toEqual([width, height]);
    // There is no byte for how opaque a point is, because all of them are.
    const points = Buffer.from(data.filter((_, i) => i % 4 < 3));
    expect(points.equals(Buffer.from(picture.lines(0, height))), name).toBe(true);
  }
});

test('of a large file, there is never more than a small part at once', async () => {
  let most = 0;
  /** Whoever wants to have a part of it says so. */
  class Watched extends Blob {
    override slice(from?: number, to?: number): Blob {
      return new Watched([super.slice(from, to)]);
    }
    override arrayBuffer(): Promise<ArrayBuffer> {
      most = Math.max(most, this.size);
      return super.arrayBuffer();
    }
  }
  const shot = named('first/black-3');
  const file = new Watched([readFileSync(pathOf(shot))]);
  expect(file.size).toBeGreaterThan(100_000);
  expect(await openPicture(file)).toMatchObject({ width: open(shot).width });
  expect(most).toBeGreaterThan(0);
  expect(most).toBeLessThan(70_000);
});

test('with more points than a large screen has, several of them become one', async () => {
  // Twice as wide, and half as high as such a screen: that is not too large.
  const size = { width: 5120, height: 800 };
  const data = new Uint8ClampedArray(size.width * (size.height + 2) * 4).fill(255);
  for (const [i, bright] of [10, 20, 60].entries()) data.fill(bright, i * 4, i * 4 + 3);
  data.fill(110, size.width * 4, size.width * 4 + 3);
  const file = (height: number) => new Blob([writePng({ ...size, height, data })]);

  const large = (await openPicture(file(size.height)))!;
  expect([large.width, large.height]).toEqual([5120, 800]);
  expect([...large.lines(0, 1).slice(0, 9)]).toEqual([10, 10, 10, 20, 20, 20, 60, 60, 60]);

  const larger = (await openPicture(file(size.height + 1)))!;
  expect([larger.width, larger.height]).toEqual([2560, 400]);
  // The average of 10, 20, 110 and 255, and of 60 and three times 255
  expect([...larger.lines(0, 1).slice(0, 6)]).toEqual([99, 99, 99, 206, 206, 206]);
  expect(larger.lines(399, 1)).toHaveLength(3 * 2560);
});
