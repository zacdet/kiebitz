import { parseSquare } from 'chessops/util';
import { describe, expect, test, vi } from 'vitest';
import { lettersOf } from './letters';
import { sample, type Area, type Picture } from './picture';
import { readPicture } from './read';
import { named, open, weights, withCopies } from './screenshots.test-support';

/** Where the board on a picture is, but as inexact as somebody draws a frame by hand. */
function drawnAround(name: string): Area {
  const [x, y, width] = named(name).board as [number, number, number];
  const off = 0.2 * (width / 8);
  return { x: x - off, y: y + off, width: width + 1.5 * off, height: width - off };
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

test('squares with something else on them are no board', () => {
  const picture = open(named('first/light-1'));
  const [left, top, width] = named('first/light-1').board as [number, number, number];
  // On every row there is the same large text, as on a page with a sudoku.
  const text = open(named('first/none-1'));
  for (let y = 0; y < width; y++) {
    const line = 80 + (y % Math.floor(width / 8));
    for (let x = 0; x < width; x++) {
      if (text.data[(line * text.width + 20 + x) * 4]! < 128) continue;
      const at = ((top + y) * picture.width + left + x) * 4;
      picture.data.fill(0, at, at + 3);
    }
  }
  expect(readPicture(picture, weights)).toEqual({ kind: 'none' });
});

test('on a pattern of squares, the app does not choose one of many boards', () => {
  // It is what many programs show behind a picture that one can see through.
  const [size, square] = [750, 10];
  const data = new Uint8ClampedArray(3 * size * size);
  for (let i = 0; i < size * size; i++) {
    const isDark = (Math.floor(i / size / square) + Math.floor((i % size) / square)) % 2;
    data.fill(isDark ? 204 : 255, 3 * i, 3 * i + 3);
  }
  const lines = (from: number, count: number) =>
    data.subarray(3 * size * from, 3 * size * (from + count));
  const picture = { width: size, height: size, depth: 3, lines };
  expect(readPicture(picture, weights).kind).toBe('several');
});

test('a picture may be as long as a whole page', () => {
  const shot = named('first/light-1');
  const { width, data } = open(shot);
  // Below the board, there is nothing any more.
  const lines = (from: number, count: number) => {
    const points = new Uint8ClampedArray(count * width * 4).fill(255);
    points.set(data.subarray(from * width * 4, (from + count) * width * 4));
    return points;
  };
  const reading = readPicture({ width, height: 12 * width, depth: 4, lines }, weights);
  expect(reading).toMatchObject({ kind: 'board', fen: shot.fen });
});

test('what a window hides on the board is not simply empty', () => {
  const shot = named('first/light-1');
  const picture = open(shot);
  const [left, top, width] = shot.board as [number, number, number];
  // It lies on the middle of the board, over three rows and four columns and a bit of others.
  const at = (squares: number, from: number) => Math.round(from + (squares * width) / 8);
  for (let y = at(2.4, top); y < at(5.6, top); y++) {
    picture.data.fill(
      250,
      (y * picture.width + at(1.7, left)) * 4,
      (y * picture.width + at(6.3, left)) * 4,
    );
  }
  const reading = readPicture(picture, weights);
  const hidden = ['c5', 'd5', 'e5', 'f5', 'c4', 'd4', 'e4', 'f4'].map((name) => parseSquare(name)!);
  expect(reading).toMatchObject({ kind: 'board', isUnusual: true });
  expect(reading).toMatchObject({ unsure: expect.arrayContaining(hidden) });
});

describe('a square that is not on the picture', () => {
  const shot = named('first/light-1');
  const [left, top, width] = shot.board as [number, number, number];
  const square = width / 8;

  /** The picture without so many squares of its board at one side. */
  function without(side: string, squares: number): Picture {
    const picture = open(shot);
    const cut = (one: string) => (side === one ? squares * square : 0);
    const [x, y] = [cut('left') && left + cut('left'), cut('top') && top + cut('top')];
    const right = cut('right') ? left + width - cut('right') : picture.width;
    const bottom = cut('bottom') ? top + width - cut('bottom') : picture.height;
    const [from, down, across, rows] = [x, y, right - x, bottom - y].map(Math.round) as [
      number,
      number,
      number,
      number,
    ];
    return sample(picture, { x: from, y: down, width: across, height: rows }, across, rows);
  }

  /** How many columns or rows there are between a square and that side. */
  const away: Record<string, (place: number) => number> = {
    left: (place) => place % 8,
    top: (place) => Math.floor(place / 8),
    right: (place) => 7 - (place % 8),
    bottom: (place) => 7 - Math.floor(place / 8),
  };

  test.each([
    ['left', 0.4, 0],
    ['left', 0.6, 1],
    ['top', 0.8, 1],
    ['right', 1, 1],
    ['bottom', 1.3, 1],
    ['left', 2, 2],
  ])('%s: without %s squares of a board, it asks about %s lines', (side, missing, lost) => {
    const reading = readPicture(without(side, missing), weights);
    if (reading.kind !== 'board') throw new Error('There is a board');
    const places = Array.from({ length: 64 }, (_, place) => place);
    const gone = places.filter((place) => away[side]!(place) < lost);
    expect(reading.unsure.map((square) => square ^ 56)).toEqual(expect.arrayContaining(gone));
    expect(reading.isUnusual).toBe(lost > 0);
    const [read, there] = [reading.fen, shot.fen!].map(lettersOf) as [string[], string[]];
    const rest = places.filter((place) => !gone.includes(place));
    expect(rest.map((place) => read[place])).toEqual(rest.map((place) => there[place]));
  });
});
