import { expect, test, type Page } from '@playwright/test';
import type { SquareName } from 'chessops/types';
import { parseSquare } from 'chessops/util';
import type { Program } from './pages/program';
import { ScreenBoard, START } from './support/board';

test('a board opens in its position, no piece has to move there', async ({ page }) => {
  // While the clock stands still, nothing on the board can move.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await openSteeredBoard(page, '6k1/5ppp/8/8/8/8/5PPP/3R2K1');
});

test('locking the board puts back what the player has not finished', async ({ page }) => {
  const pieces = '7k/P7/8/8/8/8/8/7K';
  const board = await openSteeredBoard(page, pieces);
  await board.click('h1');
  expect(await board.highlights('move-dest')).toEqual(['g1', 'g2', 'h2']);
  await steer(page, { canMove: false });
  expect(await board.highlights('move-dest')).toEqual([]);

  await steer(page, { canMove: true });
  await board.drag('a7', 'a8');
  await expect(page.getByRole('dialog')).toBeVisible();
  await steer(page, { canMove: false });
  await expect(page.getByRole('dialog')).toBeHidden();
  await board.shows(pieces);
});

test('a locked board takes no moves, but drawings', async ({ page }) => {
  const board = await openSteeredBoard(page);
  await steer(page, { canMove: false });
  await board.click('e2');
  expect(await board.highlights('move-dest')).toEqual([]);
  await board.drag('e2', 'e4');
  await board.shows(START);
  await board.click('g5', 'right');
  expect(await board.drawings()).toEqual(['g5']);

  await steer(page, { canMove: true });
  expect(await board.drawings()).toEqual(['g5']);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('marks of the program and drawings of the player leave each other alone', async ({ page }) => {
  const board = await openSteeredBoard(page);
  await board.click('a5', 'right');
  await steer(page, {
    marks: [
      { kind: 'arrow', from: square('g1'), to: square('f3') },
      { kind: 'circle', square: square('d4') },
      { kind: 'right', square: square('e4') },
      { kind: 'wrong', square: square('h7') },
    ],
  });
  expect(await board.drawings()).toEqual(['a5', 'd4', 'e4✓', 'g1f3', 'h7✗']);

  await board.click('b5');
  expect(await board.drawings()).toEqual(['d4', 'e4✓', 'g1f3', 'h7✗']);

  await steer(page, { marks: [] });
  expect(await board.drawings()).toEqual([]);
});

test('marks of the program leave the player time to choose a piece', async ({ page }) => {
  const board = await openSteeredBoard(page, '7k/P7/8/8/8/8/8/7K');
  await board.drag('a7', 'a8');
  await expect(page.getByRole('dialog')).toBeVisible();
  await steer(page, { marks: [{ kind: 'circle', square: square('h8') }] });
  expect(await board.drawings()).toEqual(['h8']);
  await page.getByRole('button', { name: 'Queen' }).click();
  await board.shows('Q6k/8/8/8/8/8/8/7K');
});

test('the pieces to choose from lie on the squares, however wide the board is', async ({
  page,
}) => {
  const pieces = 'k7/7P/8/8/8/8/8/K7';
  const board = await openSteeredBoard(page, pieces);
  // Eight equal squares of whole pixels do not fit into this.
  await steer(page, { width: 395.5 });
  for (const orientation of ['white', 'black'] as const) {
    await steer(page, { orientation });
    board.bottom = orientation;
    await board.shows(pieces);
    await board.drag('h7', 'h8');
    for (const [name, square] of [
      ['Queen', 'h8'],
      ['Knight', 'h7'],
      ['Rook', 'h6'],
      ['Bishop', 'h5'],
    ] as const) {
      const choice = page.getByRole('button', { name });
      expect(await board.distance(square, choice), `${name}, ${orientation}`).toBeLessThan(0.5);
    }
    await page.keyboard.press('Escape');
  }
});

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? 'with a finger' : 'with a mouse', () => {
    test.use({ hasTouch });

    test('squares are where the player sees them after something pushed the board down', async ({
      page,
    }) => {
      const board = await openSteeredBoard(page);
      const press = (at: string) => (hasTouch ? board.tap(at) : board.click(at));
      await press('g1');
      expect(await board.highlights('move-dest')).toEqual(['f3', 'h3']);
      await steer(page, { notice: true });
      await press('f3');
      await board.shows('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R');
    });
  });
}

for (const [button, gesture] of [
  ['left', 'moves a piece'],
  ['right', 'draws an arrow'],
] as const) {
  test(`nothing goes on when the board disappears while the player ${gesture}`, async ({
    page,
  }) => {
    const board = await openSteeredBoard(page);
    await board.grab('e2', 'e4', button);
    await leave(page);
    await expect(page.locator('cg-board')).toBeHidden();
    await expect.poll(() => framesRequested(page)).toBe(0);
  });
}

for (const [when, answer] of [
  ['at once', 'leave'],
  ['a moment later', 'leave later'],
] as const) {
  test(`the program may answer a move by taking the board away ${when}`, async ({ page }) => {
    const complaints = listenForComplaints(page);
    const board = await openSteeredBoard(page);
    await steer(page, { answer });
    await board.drag('e2', 'e4');
    await expect(page.locator('cg-board')).toBeHidden();
    expect(complaints).toEqual([]);
  });
}

test('the board may disappear as the player lets go of a piece', async ({ page }) => {
  const complaints = listenForComplaints(page);
  const board = await openSteeredBoard(page);
  await board.grab('e2', 'e4');
  await page.evaluate(() => {
    const { leave } = window as unknown as { leave: () => void };
    window.addEventListener('mouseup', leave);
  });
  await page.mouse.up();
  await expect(page.locator('cg-board')).toBeHidden();
  await expect.poll(() => framesRequested(page)).toBe(0);
  expect(complaints).toEqual([]);
});

test('a move that the program refuses goes back, and so does a promotion', async ({ page }) => {
  const pieces = '7k/P7/8/8/8/8/8/7K';
  const board = await openSteeredBoard(page, pieces);
  await steer(page, { answer: 'refuse' });
  await board.drag('h1', 'g2');
  expect(await board.drawings()).toEqual(['g2✗']);
  await board.shows(pieces);

  await board.drag('a7', 'a8');
  await page.getByRole('button', { name: 'Queen' }).click();
  expect(await board.drawings()).toEqual(['a8✗']);
  await board.shows(pieces);
  await expect(page.getByRole('dialog')).toBeHidden();

  // The player can go on from there.
  await steer(page, { answer: 'play' });
  await board.drag('h1', 'g2');
  await board.shows('7k/P7/8/8/8/8/6K1/8');
});

const square = (name: SquareName) => parseSquare(name);

/** Opens the page on which the tests take the part of the program. */
async function openSteeredBoard(page: Page, pieces = START): Promise<ScreenBoard> {
  const position = new URLSearchParams({ fen: `${pieces} w - - 0 1` });
  await page.goto(`./e2e/pages/board.html?${position}`);
  const board = new ScreenBoard(page);
  await board.shows(pieces);
  return board;
}

async function steer(page: Page, changes: Partial<Program>): Promise<void> {
  await page.evaluate((changes) => {
    (window as unknown as { steer: (changes: object) => void }).steer(changes);
  }, changes);
}

/** Goes on without the board. */
async function leave(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { leave: () => void }).leave());
}

/** Collects what shows up in the console from now on. */
function listenForComplaints(page: Page): string[] {
  const complaints: string[] = [];
  page.on('pageerror', (error) => complaints.push(error.message));
  page.on('console', (message) => complaints.push(message.text()));
  return complaints;
}

/** How many frames the page asks for in a fifth of a second. */
async function framesRequested(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const request = window.requestAnimationFrame;
    let frames = 0;
    window.requestAnimationFrame = (draw) => {
      frames++;
      return request(draw);
    };
    await new Promise((done) => setTimeout(done, 200));
    window.requestAnimationFrame = request;
    return frames;
  });
}
