import { expect, test } from '@playwright/test';
import { openBoard, piecesOnBoard, START } from './support/board';
import { contrast } from './support/colours';

test('opens with a board in the start position', async ({ page }) => {
  await openBoard(page);
  await expect(page.getByRole('heading', { name: 'Freibauer' })).toBeVisible();
});

test('plays moves by dragging, White and Black in turn', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await board.drag('d2', 'd4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await board.drag('e7', 'e5');
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('plays moves by clicking a piece and one of the squares marked for it', async ({ page }) => {
  const board = await openBoard(page);
  await board.click('g1');
  expect(await board.highlights('move-dest')).toEqual(['f3', 'h3']);
  await board.click('f3');
  await board.shows('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R');
  expect(await board.highlights('move-dest')).toEqual([]);
});

test('a move against the rules springs back', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e5');
  await board.shows(START);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('marks the last move and the king in check', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.drag('d7', 'd5');
  expect(await board.highlights('last-move')).toEqual(['d5', 'd7']);
  expect(await board.highlights('check')).toEqual([]);
  await board.drag('f1', 'b5');
  expect(await board.highlights('last-move')).toEqual(['b5', 'f1']);
  expect(await board.highlights('check')).toEqual(['e8']);
});

test('goes through the line with the arrow keys', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.drag('e7', 'e5');
  await board.drag('g1', 'f3');
  const last = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R';
  await board.shows(last);

  await page.keyboard.press('ArrowLeft');
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
  expect(await board.highlights('last-move')).toEqual(['e5', 'e7']);
  await page.keyboard.press('ArrowRight');
  await board.shows(last);
  await page.keyboard.press('ArrowUp');
  await board.shows(START);
  expect(await board.highlights('last-move')).toEqual([]);
  await page.keyboard.press('ArrowDown');
  await board.shows(last);
});

test('pieces glide, but jump where the system asks for less movement', async ({ page }) => {
  await page.clock.install();
  const board = await openBoard(page);
  await board.play('e2e4 e7e5');
  // From now on, only this lets time pass. A piece that glides takes 0.2 seconds.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const soonAfter = async (key: string) => {
    await page.clock.runFor(1000);
    await page.keyboard.press(key);
    // After 0.1 seconds, a pawn that goes two squares may stand exactly on the one in between.
    await page.clock.runFor(80);
    return page.evaluate(piecesOnBoard, false);
  };
  const [first, second] = [
    'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR',
    'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR',
  ];
  const onItsWay = 'a piece is between squares';
  expect(await soonAfter('ArrowLeft')).toBe(onItsWay);
  // Somebody changes the setting while the app is open.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await soonAfter('ArrowLeft')).toBe(START);
  expect(await soonAfter('ArrowRight')).toBe(first);
  expect(await soonAfter('ArrowRight')).toBe(second);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await soonAfter('ArrowLeft')).toBe(onItsWay);

  // One still sees where a piece comes from.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await soonAfter('ArrowRight')).toBe(second);
  await page.clock.resume();
  expect(await board.highlights('last-move')).toEqual(['e5', 'e7']);
});

test('goes through the line with buttons that rest where there is nothing more', async ({
  page,
}) => {
  const board = await openBoard(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Back')).toBeDisabled();
  await expect(button('Forward')).toBeDisabled();
  await board.drag('e2', 'e4');
  await board.drag('e7', 'e5');

  await button('Back').click();
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await button('Forward').click();
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
  await expect(button('Forward')).toBeDisabled();
  await button('To the start').click();
  await board.shows(START);
  await expect(button('To the start')).toBeDisabled();
  await button('To the end').click();
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
  await expect(button('To the end')).toBeDisabled();

  await page.keyboard.press('ArrowLeft');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('a step through the line puts back the piece in hand', async ({ page }) => {
  const board = await openBoard(page);
  await board.play('e2e4');
  await board.click('e7');
  expect(await board.highlights('selected')).toEqual(['e7']);
  await page.keyboard.press('ArrowLeft');
  await board.shows(START);
  expect(await board.highlights('selected')).toEqual([]);

  await board.grab('d2', 'd4');
  await page.keyboard.press('ArrowRight');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  expect(await board.highlights('selected')).toEqual([]);
});

test('another move from an earlier position replaces the rest of the line', async ({ page }) => {
  const board = await openBoard(page);
  await board.drag('e2', 'e4');
  await board.drag('e7', 'e5');
  await page.keyboard.press('ArrowUp');
  await board.shows(START);
  await board.drag('d2', 'd4');
  await page.keyboard.press('ArrowDown');
  await board.shows('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR');
});

test('turns the board and still plays from the other side', async ({ page }) => {
  const board = await openBoard(page);
  await board.flip();
  await board.shows(START);
  await board.drag('e2', 'e4');
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await board.flip();
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
});

test('castles and takes en passant', async ({ page }) => {
  const board = await openBoard(page);
  await board.play('e2e4 g8f6 e4e5 d7d5 e5d6');
  await board.shows('rnbqkb1r/ppp1pppp/3P1n2/8/8/8/PPPP1PPP/RNBQKBNR');
  await board.play('e7d6 g1f3 f8e7 f1e2 e8g8');
  await board.shows('rnbq1rk1/ppp1bppp/3p1n2/8/8/5N2/PPPPBPPP/RNBQK2R');
  expect(await board.highlights('last-move')).toEqual(['e8', 'g8']);
});

test.describe('a pawn on the last rank', () => {
  const pawnOnA7 = 'a2a4 b7b5 a4b5 a7a6 b5a6 g8f6 a6a7 f6g8';
  const beforePromotion = 'rnbqkbnr/P1pppppp/8/8/8/8/1PPPPPPP/RNBQKBNR';

  test('becomes the piece the player chooses', async ({ page }) => {
    const board = await openBoard(page);
    await board.play(pawnOnA7);
    await board.drag('a7', 'b8');
    await page.getByRole('button', { name: 'Knight' }).click();
    await board.shows('rNbqkbnr/2pppppp/8/8/8/8/1PPPPPPP/RNBQKBNR');
  });

  test('goes back when no piece is chosen', async ({ page }) => {
    const board = await openBoard(page);
    await board.play(pawnOnA7);
    await board.drag('a7', 'b8');
    await expect(page.getByRole('button', { name: 'Queen' })).toBeVisible();
    await page.keyboard.press('Escape');
    await board.shows(beforePromotion);
    await board.drag('a7', 'b8');
    await expect(page.getByRole('button', { name: 'Queen' })).toBeVisible();
    await board.click('e4');
    await board.shows(beforePromotion);
    await expect(page.getByRole('button', { name: 'Queen' })).toBeHidden();
  });

  test('offers the pieces where the pawn stands, whichever way round the board is', async ({
    page,
  }) => {
    // Leaves room for the board that cannot be divided into eight equal squares.
    await page.setViewportSize({ width: 1000, height: 700 });
    const board = await openBoard(page);
    await board.play(pawnOnA7);
    const offered = async () => {
      await board.drag('a7', 'b8');
      return Promise.all(
        ['Queen', 'Knight', 'Rook', 'Bishop'].map(async (name) => {
          const box = (await page.getByRole('button', { name }).boundingBox())!;
          return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
        }),
      );
    };
    const squares = () =>
      Promise.all(
        ['b8', 'b7', 'b6', 'b5'].map(async (square) => {
          const { x, y } = await board.point(square);
          return [Math.round(x), Math.round(y)];
        }),
      );
    expect(await offered()).toEqual(await squares());
    await page.keyboard.press('Escape');
    await board.flip();
    expect(await offered()).toEqual(await squares());
  });

  test('shows where the focus is, in the light and in the dark', async ({ page }) => {
    const board = await openBoard(page);
    await board.play(pawnOnA7);
    await board.drag('a7', 'b8');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      // The left edge of a button, in the middle of these squares. To cancel, the player presses
      // the rest of the board, light squares and dark ones.
      for (const [name, square] of [
        ['Queen', 'b8'],
        ['Bishop', 'b5'],
        ['Cancel', 'a8'],
        ['Cancel', 'a7'],
      ] as const) {
        const button = page.getByRole('button', { name });
        await button.focus();
        const { x } = (await button.boundingBox())!;
        const { y } = await board.point(square);
        const ring = await contrast(page, { x, y, width: 6, height: 6 });
        expect.soft(ring, `${name} on ${square}, ${colorScheme}`).toBeGreaterThan(3);
      }
    }
  });
});

test('says whose turn it is and when it is checkmate', async ({ page }) => {
  const board = await openBoard(page);
  const status = page.getByRole('status');
  await expect(status).toHaveText('White to move');
  await board.play('f2f3');
  await expect(status).toHaveText('Black to move');
  await board.play('e7e5 g2g4 d8h4');
  await expect(status).toHaveText('Checkmate');
  await page.keyboard.press('ArrowLeft');
  await expect(status).toHaveText('Black to move');
});

test.describe('on a small screen', () => {
  // Nineteen moves take a while. In the CI, WebKit needs more than a tenth of a second to paint a
  // large board at double resolution, which brought this test close to the time limit.
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

  test('says when it is stalemate', async ({ page }) => {
    const board = await openBoard(page);
    // Sam Loyd's shortest stalemate
    await board.play('e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6');
    await board.play('c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6');
    await expect(page.getByRole('status')).toHaveText('Stalemate');
  });
});
