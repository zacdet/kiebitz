import { expect, type Locator, type Page } from '@playwright/test';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };

const colours = ['red', 'green', 'blue'] as const;

/** Opens a board where both sides can move. */
export async function openBoard(page: Page): Promise<ScreenBoard> {
  await page.goto('./e2e/pages/board-for-both.html');
  const board = new ScreenBoard(page);
  await board.shows(START);
  return board;
}

/** The board as a player meets it: squares are places on the screen, pieces are where they are drawn. */
export class ScreenBoard {
  /**
   * The side at the bottom. A test that expects Black there has to say so. Read from the page, a
   * board turned the wrong way would go unnoticed.
   */
  bottom: 'white' | 'black' = 'white';

  /** So many milliseconds it waits for a position. Without this, it is as long as for all else. */
  patience?: number;

  constructor(private readonly page: Page) {}

  /** Waits until the pieces have come to rest in this position (the first field of a FEN). */
  async shows(pieces: string): Promise<void> {
    const options = { intervals: [50], timeout: this.patience };
    await expect.poll(() => this.pieces(), options).toBe(pieces);
  }

  /** Waits until the pieces have come to rest in one of these positions, and says which. */
  async showsOneOf(positions: Pick<ReadonlySet<string>, 'has'>): Promise<string> {
    let pieces = '';
    const look = async () => {
      pieces = await this.pieces();
      return positions.has(pieces) ? 'one of them' : pieces;
    };
    await expect.poll(look, { intervals: [50], timeout: this.patience }).toBe('one of them');
    return pieces;
  }

  /**
   * Turns the clock of the page forward until something is so, and says which positions the board
   * has shown up to then. Each of them has to stay for a second at least.
   */
  async watchUntil(isSo: (seen: string[]) => boolean | Promise<boolean>): Promise<string[]> {
    const seen: string[] = [];
    let before = '';
    for (let step = 0; !(await isSo(seen)); step++) {
      expect(step, 'it takes no longer than two minutes').toBeLessThan(300);
      await this.page.clock.runFor(400);
      const pieces = await this.pieces();
      // Pieces that were on their way are somewhere else by now.
      if (pieces === before && pieces !== seen.at(-1)) seen.push(pieces);
      before = pieces;
    }
    return seen;
  }

  /** Plays moves like "e2e4 e7e5". */
  async play(moves: string): Promise<void> {
    for (const move of moves.split(' ')) await this.drag(move.slice(0, 2), move.slice(2));
  }

  /** Moves the mouse from square to square with a button held down. */
  async drag(from: string, to: string, button: 'left' | 'right' = 'left'): Promise<void> {
    await this.grab(from, to, button);
    await this.page.mouse.up({ button });
    await this.nextFrame();
  }

  /** The same without letting go. */
  async grab(from: string, to: string, button: 'left' | 'right' = 'left'): Promise<void> {
    await this.moveMouseTo(from);
    await this.page.mouse.down({ button });
    await this.moveMouseTo(to);
    await this.nextFrame();
  }

  async click(square: string, button: 'left' | 'right' = 'left'): Promise<void> {
    await this.drag(square, square, button);
  }

  /** Turns the board with the button below it. */
  async flip(): Promise<void> {
    await this.page.getByRole('button', { name: 'Flip board' }).click();
    this.bottom = this.bottom === 'white' ? 'black' : 'white';
  }

  /** Touches a square with a finger. */
  async tap(square: string): Promise<void> {
    const { x, y } = await this.point(square);
    await this.page.touchscreen.tap(x, y);
    await this.nextFrame();
  }

  /**
   * What is drawn on the board: a circle as "e4", an arrow as "g1f3", a sign as "e4✓". With a
   * colour, only what looks more like it than like the other two.
   */
  async drawings(colour?: (typeof colours)[number]): Promise<string[]> {
    await this.nextFrame();
    const drawn = await this.page
      .locator('.cg-shapes :is(circle, line), .cg-custom-svgs text')
      .evaluateAll((all) =>
        all.map((shape) => {
          const toScreen = (shape as SVGGraphicsElement).getScreenCTM()!;
          const point = (x: string, y: string) => {
            const inside = [x, y].map((name) => Number(shape.getAttribute(name)));
            return new DOMPoint(...inside).matrixTransform(toScreen).toJSON() as Point;
          };
          const parts = getComputedStyle(shape).stroke.match(/\d+/g)?.map(Number) ?? [];
          if (shape.matches('circle')) return { points: [point('cx', 'cy')], sign: '', parts };
          if (shape.matches('line')) {
            return { points: [point('x1', 'y1'), point('x2', 'y2')], sign: '', parts };
          }
          return { points: [point('x', 'y')], sign: shape.textContent, parts };
        }),
      );
    const box = await this.box();
    return drawn
      .filter(({ parts }) => !colour || colours[parts.indexOf(Math.max(...parts))] === colour)
      .map(({ points, sign }) => points.map((at) => this.squareAt(at, box)).join('') + sign)
      .sort();
  }

  /** The same while the clock stands still. There is no next picture unless it runs for a moment. */
  async drawingsAtStop(colour?: (typeof colours)[number]): Promise<string[]> {
    const [drawn] = await Promise.all([this.drawings(colour), this.page.clock.runFor(100)]);
    return drawn;
  }

  /** The squares highlighted as selected, as possible, as the last move or as the king in check. */
  async highlights(kind: 'selected' | 'move-dest' | 'last-move' | 'check'): Promise<string[]> {
    await this.nextFrame();
    const middles = await this.page.locator(`cg-board square.${kind}:visible`).evaluateAll((all) =>
      all.map((square) => {
        const { x, y, width, height } = square.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      }),
    );
    const box = await this.box();
    return middles.map((middle) => this.squareAt(middle, box)).sort();
  }

  /** The middle of a square on the screen. */
  async point(square: string): Promise<Point> {
    return middleOf(square, await this.box(), this.bottom);
  }

  /** How many pixels lie between the middle of a square and the middle of something on the page. */
  async distance(square: string, element: Locator): Promise<number> {
    const { x, y } = await this.point(square);
    const box = (await element.boundingBox())!;
    return Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y);
  }

  /** Where the board is on the screen, and how big. */
  async box(): Promise<Box> {
    return (await this.page.locator('cg-board').boundingBox())!;
  }

  private squareAt(point: Point, box: Box): string {
    let column = Math.floor(((point.x - box.x) / box.width) * 8);
    let row = Math.floor(((point.y - box.y) / box.height) * 8);
    if (this.bottom === 'black') [column, row] = [7 - column, 7 - row];
    return String.fromCharCode('a'.charCodeAt(0) + column) + (8 - row);
  }

  private async moveMouseTo(square: string): Promise<void> {
    const { x, y } = await this.point(square);
    await this.page.mouse.move(x, y);
  }

  /** The board draws once per frame and looks at the mouse no more often. No hand is faster than that. */
  private nextFrame(): Promise<void> {
    return this.page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
  }

  private pieces(): Promise<string> {
    return this.page.evaluate(piecesOnBoard, this.bottom === 'black');
  }
}

/** Where the middle of a square is, on a board that takes up this box. */
export function middleOf(square: string, box: Box, bottom: 'white' | 'black'): Point {
  let column = square.charCodeAt(0) - 'a'.charCodeAt(0);
  let row = 8 - Number(square[1]);
  if (bottom === 'black') [column, row] = [7 - column, 7 - row];
  return {
    x: box.x + ((column + 0.5) * box.width) / 8,
    y: box.y + ((row + 0.5) * box.height) / 8,
  };
}

/** Runs in the page: the pieces as in the first field of a FEN, or why there is no position yet. */
export function piecesOnBoard(flipped: boolean): string {
  const board = document.querySelector('cg-board');
  if (!board) return 'there is no board';
  const whole = board.getBoundingClientRect();
  const squares = Array.from({ length: 8 }, () => Array<string>(8).fill('1'));
  for (const piece of board.querySelectorAll('piece')) {
    const box = piece.getBoundingClientRect();
    const file = ((box.x + box.width / 2 - whole.x) / whole.width) * 8 - 0.5;
    const rank = ((box.y + box.height / 2 - whole.y) / whole.height) * 8 - 0.5;
    const [column, row] = [Math.round(file), Math.round(rank)];
    const settled = Math.hypot(file - column, rank - row) < 0.05;
    if (!settled || !squares[row]?.[column]) return 'a piece is between squares';
    const role = [...piece.classList].find((name) => name !== 'white' && name !== 'black')!;
    const letter = role === 'knight' ? 'n' : role[0]!;
    squares[flipped ? 7 - row : row]![flipped ? 7 - column : column] = piece.classList.contains(
      'white',
    )
      ? letter.toUpperCase()
      : letter;
  }
  return squares
    .map((row) => row.join('').replace(/1+/g, (empty) => String(empty.length)))
    .join('/');
}
