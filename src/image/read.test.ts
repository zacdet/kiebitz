import { describe, expect, test, vi } from 'vitest';
import type { Area } from './picture';
import { readPicture } from './read';
import { named, open, weights, withCopies } from './screenshots.test-support';

/** Where the board on a picture is, but as inexact as somebody draws a frame by hand. */
function drawnAround(name: string, off = 0.2): Area {
  const [x, y, width] = named(name).board as [number, number, number];
  const square = width / 8;
  return {
    x: x - off * square,
    y: y + off * square,
    width: width + 1.5 * off * square,
    height: width - off * square,
  };
}

// On a busy machine, each of these pictures may take some seconds.
vi.setConfig({ testTimeout: 60_000 });

describe('a frame that somebody has drawn', () => {
  test('is only about where the board is', () => {
    const shot = named('first/dark-7');
    const picture = open(shot);
    const reading = readPicture(picture, weights, drawnAround('first/dark-7'));
    expect(reading).toMatchObject({ kind: 'board', fen: shot.fen, below: 'black' });
  });

  test('says which one of two boards it is', () => {
    const picture = open(named('first/two-1'));
    const several = readPicture(picture, weights);
    if (several.kind !== 'several') throw new Error('There are two');
    expect(several.boards).toHaveLength(2);
    for (const board of several.boards) {
      const [x, y] = [expect.closeTo(board.x, 0), expect.closeTo(board.y, 0)];
      const reading = readPicture(picture, weights, board);
      expect(reading).toMatchObject({ kind: 'board', board: { x, y } });
    }
  });

  test('helps where one can hardly tell the squares from each other', () => {
    const shot = named('first/light-6');
    const picture = open(shot);
    const [left, top, width] = shot.board as [number, number, number];
    const { data } = picture;
    const colourAt = (x: number, y: number) => {
      const at = (Math.round(y) * picture.width + Math.round(x)) * 4;
      return String([...data.subarray(at, at + 3)]);
    };
    // The middle of the two upper left squares, or their edge if a piece stands there
    const [light, dark] = [0.04, 1.04].map((x) =>
      colourAt(left + (x * width) / 8, top + 0.5 * (width / 8)),
    );
    expect(light).not.toBe(dark);
    for (let y = top; y < top + width; y++) {
      for (let x = left; x < left + width; x++) {
        const colour = colourAt(x, y);
        const pale = colour === light ? 203 : colour === dark ? 200 : undefined;
        if (pale) data.fill(pale, (y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3);
      }
    }
    expect(readPicture(picture, weights).kind).toBe('none');
    const reading = readPicture(picture, weights, drawnAround('first/light-6'));
    expect(reading).toMatchObject({ kind: 'board', fen: shot.fen });
  });
});

describe('the whole board is in doubt', () => {
  test.each([
    ['not as the picture is', {}, 1, false],
    ['if a king is missing', { g2: 'e2' }, 1, true],
    ['if there are more rooks than at the beginning', { b1: 'd1', f1: 'd1' }, 1, true],
    ['if several pieces might be others', { a7: 'g7', b6: 'g7', e5: 'g7' }, 0.5, true],
  ])('%s', (_, squares, strength, isUnusual) => {
    const picture = withCopies(named('first/light-1'), squares, strength);
    expect(readPicture(picture, weights)).toMatchObject({ kind: 'board', isUnusual });
  });
});
