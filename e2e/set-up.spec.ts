import { expect, test, type Locator, type Page } from '@playwright/test';
import { best, moves, openWith, status } from './support/analysis';
import { ScreenBoard, START, type Point } from './support/board';
import { tooSmallForFingers } from './support/look';
import { arrow } from './support/tabs';
import {
  enlargeLetters,
  largeLettersFit,
  nothingOutside,
  pressBack,
  tenWindows,
} from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const start = `${START} w KQkq - 0 1`;
const empty = '8/8/8/8/8/8/8/8';
/** The two kings with a pawn each. Nobody can castle, and the game goes on. */
const few = '4k3/4p3/8/8/8/8/4P3/4K3 w - - 0 1';

const setUp = (page: Page) =>
  page.getByRole('button', { name: /^(Set up position|Stellung aufbauen) …$/ });
const done = (page: Page) => page.getByRole('button', { name: /^(Done|Fertig)$/ });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const toMove = (page: Page, side: string) => button(page, `${side} to move`);
const isToMove = (page: Page, side: string) =>
  expect(toMove(page, side)).toHaveAttribute('aria-pressed', 'true');
const canCastle = (page: Page) => page.getByRole('checkbox');

/** One of the pieces next to the board, like "White queen". */
function inBox(page: Page, piece: string) {
  const [side, name] = piece.split(' ');
  return page.getByRole('group', { name: side }).getByRole('button', { name });
}

/**
 * Opens the analysis board with this position. In place of the engine, something else finds nothing
 * about it, and these about whatever comes next. Also returns what the app has told it so far.
 */
async function openAnalysis(page: Page, fen = start, ...findings: string[][]) {
  const { board, told } = await openWith(page, fen, [undefined, ...findings]);
  await expect.poll(async () => (await told()).at(-1)).toMatch(/^go /);
  return { board, told };
}

/** The same, and begins to set up another one. Returns what the engine is told from then on. */
async function openSetUp(page: Page, fen?: string, ...findings: string[][]) {
  const { board, told: toldInAll } = await openAnalysis(page, fen, ...findings);
  const before = (await toldInAll()).length;
  await setUp(page).click();
  await expect(done(page)).toBeVisible();
  return { board, told: async () => (await toldInAll()).slice(before) };
}

/** Checks about which positions the app has asked the engine. It asks about each of them twice. */
const isAskedAbout = (told: () => Promise<string[]>, fens: string[]) =>
  expect
    .poll(async () => [...new Set((await told()).filter((one) => one.startsWith('position')))])
    .toEqual(fens.map((fen) => `position fen ${fen}`));

/** Two clicks so close together that nothing can happen in between. */
const clickTwice = (button: Locator) =>
  button.evaluate((element: HTMLElement) => {
    element.click();
    element.click();
  });

/** Drags something from one place on the page to another one. */
async function dragWithMouse(page: Page, from: Point, to: Point) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

/** The same with a finger. Playwright itself can only tap, so this asks Chromium. */
async function dragWithFinger(page: Page, from: Point, to: Point) {
  const session = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [from]);
  for (const part of [0.25, 0.5, 0.75, 1]) {
    const [x, y] = [from.x + part * (to.x - from.x), from.y + part * (to.y - from.y)];
    await touch('touchMove', [{ x, y }]);
  }
  await touch('touchEnd', []);
  await session.detach();
}

async function middleOf(page: Page, piece: string): Promise<Point> {
  const { x, y, width, height } = (await inBox(page, piece).boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

/** Drags pieces from next to the board onto it, like "White queen e4". */
async function bring(page: Page, board: ScreenBoard, pieces: string[], drag = dragWithMouse) {
  for (const one of pieces) {
    const [, piece, square] = one.match(/(.*) (.*)/)!;
    await drag(page, await middleOf(page, piece!), await board.point(square!));
  }
}

test.describe('from an empty board to the best moves', () => {
  const wanted = '4k3/8/8/3q4/8/8/8/5RK1';
  const found = [
    'score cp 500 nodes 1 pv d5d4 g1h1',
    'score cp 450 nodes 1 pv d5c5 g1h1',
    'score cp 300 nodes 1 pv e8e7 f1e1',
  ];

  /** It is Black's turn, and then everything is as if a game had led there. */
  async function finish(page: Page, board: ScreenBoard, told: () => Promise<string[]>) {
    await board.shows(wanted);
    await isToMove(page, 'White');
    await page.getByText('Black to move').click();
    await done(page).click();
    await expect(status(page)).toHaveText('Black is winning (−5.0)');
    await expect(best(page)).toHaveCount(3);
    await expect(best(page).first()).toHaveAccessibleName(
      'queen d4 check: Black is winning (−5.0)',
    );
    expect(await board.drawings('blue')).toEqual(['d5d4']);
    await board.shows(wanted);
    await isAskedAbout(told, [`${wanted} b - - 0 1`]);
    await best(page).first().click();
    await board.shows('4k3/8/8/8/3q4/8/8/5RK1');
    await expect(moves(page)).toHaveCount(0);
  }

  test.describe('with a finger', () => {
    test.use({ hasTouch: true });

    test('one taps a piece and then a square', async ({ page }) => {
      const { board, told } = await openSetUp(page, start, found);
      await button(page, 'Clear board').tap();
      await board.shows(empty);
      for (const [piece, squares] of [
        ['White king', ['g1']],
        ['White rook', ['f1']],
        // Whatever a piece is put onto is gone.
        ['Black king', ['d5', 'e8']],
        ['Black queen', ['d5']],
      ] as const) {
        await inBox(page, piece).tap();
        for (const square of squares) await board.tap(square);
      }
      await finish(page, board, told);
    });

    test('one drags them', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'In WebKit, Playwright cannot drag with a finger');
      const { board, told } = await openSetUp(page, start, found);
      await button(page, 'Clear board').tap();
      await board.shows(empty);
      // No finger keeps quite still, and that is still a tap.
      const king = await middleOf(page, 'White king');
      await dragWithFinger(page, king, { x: king.x + 3, y: king.y });
      await expect(inBox(page, 'White king')).toHaveAttribute('aria-pressed', 'true');
      await inBox(page, 'White king').tap();
      const pieces = ['White king g1', 'White rook a1', 'Black king e8', 'Black queen d5'];
      await bring(page, board, [...pieces, 'Black pawn d6'], dragWithFinger);
      await board.shows('4k3/8/3p4/3q4/8/8/8/R5K1');
      // A piece that has only been tapped stays where it is.
      await board.tap('g1');
      await dragWithFinger(page, await board.point('a1'), await board.point('f1'));
      // Whatever leaves the board is gone.
      await dragWithFinger(page, await board.point('d6'), await middleOf(page, 'Black king'));
      await finish(page, board, told);
    });
  });

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 360, height: 640 },
  ]) {
    test(`with the mouse, one drags them: ${viewport.width} pixels wide`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const { board, told } = await openSetUp(page, start, found);
      await button(page, 'Clear board').click();
      await board.shows(empty);
      const pieces = ['White king g1', 'White rook a1', 'Black king d5', 'Black queen d5'];
      await bring(page, board, [...pieces, 'Black king e8', 'Black pawn d6']);
      await board.shows('4k3/8/3p4/3q4/8/8/8/R5K1');
      await board.drag('a1', 'f1');
      await dragWithMouse(page, await board.point('d6'), await middleOf(page, 'Black king'));
      await finish(page, board, told);
    });
  }
});

test('says at once why a position cannot come up in a game, and never asks the engine about it', async ({
  page,
}) => {
  const { board, told } = await openSetUp(page, few);
  const isImpossible = async (why: string, circles: string[]) => {
    await expect(status(page)).toHaveText(why);
    expect(await board.drawings('blue')).toEqual(circles);
    // Nobody has to press this to find out, and it does nothing.
    await expect(done(page)).toBeDisabled();
    await done(page).click({ force: true });
    await expect(status(page)).toHaveText(why);
  };
  const isPossible = async () => {
    await expect(status(page)).toHaveText('Choose a piece and then a square, or drag it.');
    expect(await board.drawings()).toEqual([]);
    await expect(done(page)).toBeEnabled();
  };

  await isPossible();
  await bring(page, board, ['White pawn h8']);
  await isImpossible('No pawn ever stands on the first or last rank', ['h8']);
  await board.drag('h8', 'h7');
  await isPossible();
  await bring(page, board, ['White king a1']);
  await isImpossible('White has more than one king', ['a1', 'e1']);
  await board.drag('a1', 'e1');
  await isPossible();
  await board.drag('e1', 'd7');
  await isImpossible('Two kings never stand next to each other', ['d7', 'e8']);
  await dragWithMouse(page, await board.point('d7'), await middleOf(page, 'White king'));
  await isImpossible('White has no king', []);
  await button(page, 'Starting position').click();
  await isPossible();
  await bring(page, board, ['Black knight e5']);
  await isImpossible('Black has more pieces than there can be', ['b8', 'e5', 'g8']);
  await button(page, 'Clear board').click();
  await bring(page, board, ['White king e1', 'Black king e8', 'White rook a8']);
  await isImpossible('Black is in check, but not to move', ['e8']);

  // With Black to move, it is possible after all.
  await toMove(page, 'Black').click();
  await isPossible();
  await done(page).click();
  await expect(setUp(page)).toBeVisible();
  await isAskedAbout(told, ['R3k3/8/8/8/8/8/8/4K3 b - - 0 1']);
});

test('putting pieces somewhere is no game of chess', async ({ page }) => {
  const { board } = await openSetUp(page, 'r3k3/8/8/3pP3/8/8/8/R3K2R w KQq - 0 1');
  // Nobody castles.
  await board.drag('e1', 'g1');
  await board.shows('r3k3/8/8/3pP3/8/8/8/R5KR');
  await board.drag('g1', 'h1');
  await board.shows('r3k3/8/8/3pP3/8/8/8/R6K');
  // Nobody takes in passing.
  await board.drag('e5', 'd6');
  await board.shows('r3k3/8/3P4/3p4/8/8/8/R6K');
  // No pawn becomes anything else, and a piece may go anywhere.
  await board.drag('d6', 'd8');
  await board.shows('r2Pk3/8/8/3p4/8/8/8/R6K');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await board.click('a1');
  await board.click('f6');
  await board.shows('r2Pk3/8/5R2/3p4/8/8/8/7K');
  // The same piece once more changes nothing, and neither does one that never gets to the board.
  await bring(page, board, ['White rook f6']);
  await dragWithMouse(page, await middleOf(page, 'White rook'), await middleOf(page, 'Black pawn'));
  await board.shows('r2Pk3/8/5R2/3p4/8/8/8/7K');
  await dragWithMouse(page, await board.point('f6'), await middleOf(page, 'Black pawn'));
  await board.shows('r2Pk3/8/8/3p4/8/8/8/7K');
  // And what is gone does not come back with the next one.
  await board.drag('h1', 'g1');
  await board.shows('r2Pk3/8/8/3p4/8/8/8/6K1');
});

test('whoever takes hold of a piece on the board gets that one, whatever they have tapped before', async ({
  page,
}) => {
  const { board } = await openSetUp(page);
  await board.click('d1');
  await board.drag('g1', 'f3');
  await board.shows('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R');
  await board.click('d1');
  await dragWithMouse(page, await board.point('a1'), await middleOf(page, 'White rook'));
  await board.shows('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/1NBQKB1R');
  // A tap takes hold of a piece as well. It only goes to a square that is empty.
  await board.click('d1');
  await board.click('b8');
  expect(await board.highlights('selected')).toEqual(['b8']);
  await board.click('c6');
  await board.shows('r1bqkbnr/pppppppp/2n5/8/8/5N2/PPPPPPPP/1NBQKB1R');
});

test('a tap does what one has chosen last, and nothing else', async ({ page }) => {
  const { board } = await openSetUp(page, few);
  const isChosen = async (...names: string[]) => {
    // One of the two sides is always the one to move.
    const pressed = page.locator('[aria-pressed=true]:not([aria-label="To move"] *)');
    await expect
      .poll(() =>
        pressed.evaluateAll((all) => all.map((one) => one.ariaLabel ?? one.textContent!.trim())),
      )
      .toEqual(names);
  };
  // Somebody has already taken hold of a piece on the board.
  await board.click('e1');
  expect(await board.highlights('selected')).toEqual(['e1']);
  await inBox(page, 'White queen').click();
  await isChosen('queen');
  expect(await board.highlights('selected')).toEqual([]);
  await board.click('c3');
  await board.click('c4');
  await board.shows('4k3/4p3/8/8/2Q5/2Q5/4P3/4K3');
  // It stays chosen while somebody drags another one, and where a piece stands already.
  await bring(page, board, ['Black pawn a5']);
  await isChosen('queen');
  await board.click('a5');
  await board.drag('c3', 'h3');
  await board.shows('4k3/4p3/8/Q7/2Q5/7Q/4P3/4K3');
  // Whoever drags a piece away and back again has not tapped its square.
  await board.grab('e2', 'd3');
  const { x, y } = await board.point('e2');
  await page.mouse.move(x, y);
  await page.mouse.up();
  await board.shows('4k3/4p3/8/Q7/2Q5/7Q/4P3/4K3');

  await button(page, 'Delete').click();
  await isChosen('Delete');
  for (const square of ['c4', 'd4', 'h3']) await board.click(square);
  await board.shows('4k3/4p3/8/Q7/8/8/4P3/4K3');
  // Nothing is chosen any more, so a tap takes hold of a piece again.
  await button(page, 'Delete').click();
  await isChosen();
  await board.click('a5');
  await board.click('a6');
  await board.shows('4k3/4p3/Q7/8/8/8/4P3/4K3');
});

test('begins with the position that is there, and whoever cancels gets everything back', async ({
  page,
}) => {
  const { board, told } = await openAnalysis(page);
  await board.play('e2e4 e7e5');
  await page.keyboard.press('ArrowLeft');
  const shown = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR';
  await board.shows(shown);
  await expect.poll(async () => (await told()).at(-1)).toMatch(/^go /);
  await setUp(page).click();
  await isToMove(page, 'Black');
  await board.shows(shown);
  await expect.poll(async () => (await told()).at(-1)).toBe('stop');

  // Turning the board does not change what is on it, and it stays turned.
  await board.flip();
  await board.shows(shown);
  await board.drag('e4', 'e5');
  await board.shows('rnbqkbnr/pppppppp/8/4P3/8/8/PPPP1PPP/RNBQKBNR');
  await button(page, 'Clear board').click();
  await board.shows(empty);
  await isToMove(page, 'Black');
  await button(page, 'Starting position').click();
  await board.shows(START);
  await isToMove(page, 'White');

  const before = (await told()).length;
  await arrow(page).click();
  await board.shows(shown);
  await expect(moves(page)).toHaveCount(2);
  await expect(moves(page).first()).toHaveAttribute('aria-current', 'true');
  await isAskedAbout(async () => (await told()).slice(before), [`${shown} b KQkq - 0 1`]);
});

test('the way back leads from the question to the pieces, and from there to the analysis board', async ({
  page,
  browserName,
}) => {
  const { board } = await openAnalysis(page);
  await board.play('e2e4 e7e5');
  const shown = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR';
  const changed = 'rnbqkbnr/pppp1ppp/8/P3p3/4P3/8/1PPP1PPP/RNBQKBNR';
  const goBack = () => pressBack(page, browserName);
  const change = async () => {
    await setUp(page).click();
    await board.drag('a2', 'a5');
    await board.shows(changed);
    await done(page).click();
    await expect(canCastle(page)).toHaveCount(4);
  };
  await change();
  await goBack();
  await expect(button(page, 'Clear board')).toBeVisible();
  await board.shows(changed);
  await page.goForward();
  await expect(canCastle(page)).toHaveCount(4);
  await goBack();
  await goBack();
  await expect(moves(page)).toHaveCount(2);
  await board.shows(shown);

  // There is no way forth to the question where nothing is left to ask.
  await change();
  await goBack();
  await button(page, 'Clear board').click();
  await page.goForward();
  await board.shows(empty);
  await goBack();
  await expect(moves(page)).toHaveCount(2);

  // Whoever loads the page again begins anew, and then it is the same way.
  await change();
  await page.reload();
  await setUp(page).click();
  await done(page).click();
  await expect(canCastle(page)).toHaveCount(4);
  await goBack();
  await expect(button(page, 'Clear board')).toBeVisible();
});

test('whoever is done with it does not come by there on the way back', async ({ page }) => {
  const { board } = await openAnalysis(page);
  // The app itself may still be on its way back, and `page.goBack` would not wait for that. Neither
  // would WebKit: when two steps come at once, it only takes one. So the app goes first.
  const goBack = async () => {
    await expect(setUp(page)).toBeVisible();
    await page.evaluate(() => setTimeout(() => history.back()));
  };
  await setUp(page).click();
  await done(page).click();
  await arrow(page).click();
  await arrow(page).click();
  await goBack();
  await expect(page).toHaveURL(/#sources$/);
  await page.goForward();

  // Whoever loads the page again has to begin anew.
  await setUp(page).click();
  await page.reload();
  await setUp(page).click();
  await board.drag('a2', 'a5');
  await done(page).click();
  await done(page).click();
  await expect(page).toHaveURL(/_w_-_-_0_1$/);

  // This time, nothing changes.
  await setUp(page).click();
  await done(page).click();
  await done(page).click();
  await goBack();
  await expect(page).toHaveURL(/_w_KQkq_-_0_1$/);
  await board.shows(START);
  await page.goBack();
  await expect(page).toHaveURL(/#sources$/);
});

test('what the board plays by itself waits until somebody is back', async ({ page }) => {
  await page.clock.install();
  const { board } = await openAnalysis(page, few, [
    'score cp 0 nodes 1 pv e7e5 d1d2 e8d7',
    'score cp 0 nodes 1 pv e8d7',
    'score cp 0 nodes 1 pv e8f7',
  ]);
  await board.play('e1d1');
  await expect(best(page)).toHaveCount(3);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await best(page).first().click();
  await page.clock.runFor(1000);
  const shown = '4k3/8/8/4p3/8/8/4P3/3K4';
  await board.shows(shown);
  await setUp(page).click();
  await board.shows(shown);
  await isToMove(page, 'White');
  await page.clock.runFor(10_000);
  await arrow(page).click();
  await board.shows(shown);
});

test('asks who can still castle, but only where king and rook stand as at first', async ({
  page,
}) => {
  const { board, told } = await openSetUp(page);
  // The board stays turned until the end, also where another address begins.
  await board.flip();
  await done(page).click();
  const isNoSoFar = async () => {
    await expect(status(page)).toHaveText('White to move. Which of these is true?');
    await expect(canCastle(page)).toHaveCount(4);
    for (const one of await canCastle(page).all()) await expect(one).not.toBeChecked();
  };
  await isNoSoFar();
  // The question is about this position, so it does not change any more.
  await board.drag('e2', 'e4');
  await board.click('e2');
  await board.shows(START);
  await page.getByText('Black can still castle long').click();

  // Whoever starts over has not said anything about it.
  await arrow(page).click();
  await button(page, 'Starting position').click();
  await done(page).click();
  await isNoSoFar();
  await page.getByText('Black can still castle long').click();

  // Back at the pieces, the same rook stands somewhere else for a while.
  await arrow(page).click();
  await board.drag('a8', 'a6');
  await done(page).click();
  await expect(canCastle(page)).toHaveCount(3);
  await arrow(page).click();
  await board.drag('a6', 'a8');
  await done(page).click();
  await page.getByRole('checkbox', { name: 'White can still castle short' }).check();
  await done(page).click();
  await expect(setUp(page)).toBeVisible();
  await isAskedAbout(told, [`${START} w Kq - 0 1`]);

  // Without the king, a rook says nothing. And nobody can unless somebody says so.
  await setUp(page).click();
  await board.drag('e1', 'e3');
  await board.drag('h8', 'h6');
  await done(page).click();
  await expect(canCastle(page)).toHaveCount(1);
  await expect(canCastle(page)).toHaveAccessibleName('Black can still castle long');
  await done(page).click();
  const last = 'rnbqkbn1/pppppppp/7r/8/8/4K3/PPPPPPPP/RNBQ1BNR';
  await isAskedAbout(told, [`${START} w Kq - 0 1`, `${last} w - - 0 1`]);
});

test('a game may be over in it, and then the engine has nothing to do', async ({ page }) => {
  const { board, told } = await openSetUp(page, '7k/8/5QK1/8/8/8/8/8 b - - 0 1');
  await board.drag('f6', 'f7');
  await done(page).click();
  await expect(status(page)).toHaveText('Stalemate');
  await setUp(page).click();
  await board.drag('f7', 'g7');
  await done(page).click();
  await expect(status(page)).toHaveText('Checkmate');
  await expect(best(page)).toHaveCount(0);
  await isAskedAbout(told, []);
  // Every one of them has an address of its own, so there is a way back to the last one.
  await page.goBack();
  await expect(status(page)).toHaveText('Stalemate');
});

test('whoever changes nothing gets the same position again', async ({ page }) => {
  const { board, told } = await openSetUp(page, few);
  await board.drag('e1', 'd1');
  await board.drag('d1', 'e1');
  await clickTwice(done(page));
  await expect(setUp(page)).toBeVisible();
  await board.shows(few.split(' ')[0]!);
  await isAskedAbout(told, [few]);
  // And there is one way back, not two.
  await page.goBack();
  await expect(page).toHaveURL(/#sources$/);
});

test('a double click goes only one step', async ({ page }) => {
  const { board } = await openSetUp(page);
  await done(page).dblclick();
  await expect(status(page)).toHaveText('White to move. Which of these is true?');
  // The arrow stays in the same place.
  await arrow(page).dblclick();
  await expect(button(page, 'Delete')).toHaveAttribute('aria-pressed', 'false');
  // However fast the clicks come, one step back from the position is the one before.
  const isOneStep = async () => {
    await expect(setUp(page)).toBeVisible();
    await expect(page).toHaveURL(/_w_-_-_0_1$/);
    await page.goBack();
    await expect(page).toHaveURL(/_w_KQkq_-_0_1$/);
  };
  await done(page).click();
  await clickTwice(done(page));
  await isOneStep();
  // The same without the question
  await setUp(page).click();
  await board.drag('e1', 'e3');
  await board.drag('e8', 'e6');
  await clickTwice(done(page));
  await isOneStep();
  await setUp(page).click();
  await arrow(page).dblclick();
  await expect(setUp(page)).toBeVisible();
  await expect(page).toHaveURL(/_w_KQkq_-_0_1$/);
});

test('Enter goes on, but only one step, however long somebody holds it down', async ({ page }) => {
  await openSetUp(page);
  const hold = async () => {
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
  };
  const isAsked = async () => {
    await expect(status(page)).toHaveText('White to move. Which of these is true?');
    await expect(canCastle(page)).toHaveCount(4);
  };
  // Nothing is chosen, and then the button itself.
  await hold();
  await isAsked();
  await arrow(page).click();
  await done(page).focus();
  await hold();
  await isAsked();
  await expect(done(page)).toBeFocused();
  await hold();
  await expect(setUp(page)).toBeVisible();
  await expect(page).toHaveURL(/_w_-_-_0_1$/);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, locale: 'de-DE' });

  test('everything is large enough and in sight in every window', async ({ page }) => {
    test.slow();
    await openAnalysis(page);
    const isLargeEnough = async (...controls: Locator[]) => {
      for (const size of tenWindows) {
        await test.step(`${size.width} x ${size.height}`, async () => {
          await page.setViewportSize(size);
          await expect(() => nothingOutside(page)).toPass({ timeout: 2_000 });
          for (const one of controls) await expect(one).toBeInViewport({ ratio: 1 });
          expect(await page.evaluate(tooSmallForFingers)).toEqual([]);
        });
      }
    };
    await isLargeEnough(setUp(page), button(page, 'Zum Ende'));
    await setUp(page).click();
    await isLargeEnough(done(page), button(page, 'Löschen'), button(page, 'Brett drehen'));
    await done(page).click();
    await isLargeEnough(done(page), canCastle(page).last());
  });
});

test.describe('with the longer German words', () => {
  test.use({ locale: 'de-DE' });

  /** Where these are in every window. Until everything is in its place there, it looks again. */
  async function places(page: Page, ...elements: ReturnType<Page['locator']>[]) {
    const found = [];
    for (const size of tenWindows) {
      await page.setViewportSize(size);
      // Some of them stand somewhere else then, and the page gets to know that with the next frame.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      await expect(() => nothingOutside(page), `${size.width} pixels`).toPass({ timeout: 2_000 });
      found.push(await Promise.all(elements.map((one) => one.boundingBox())));
    }
    return found;
  }

  /** Brings up the shortest of all the sentences. */
  async function sayTheShortest(page: Page) {
    await button(page, 'Brett leeren').click();
    await expect(status(page)).toHaveText('Weiß hat keinen König');
  }

  /** Brings up the longest one. */
  async function sayTheLongest(page: Page) {
    await bring(page, new ScreenBoard(page), ['Weiß Bauer e8']);
    await expect(status(page)).toHaveText('Auf der ersten und letzten Reihe steht nie ein Bauer');
  }

  test('the board never moves, nor does anything below it, and nobody has to scroll', async ({
    page,
  }) => {
    // All ten windows, nine times
    test.slow();
    await openAnalysis(page);
    const board = page.locator('cg-board');
    const before = await places(page, board);

    await setUp(page).click();
    expect(await places(page, board)).toEqual(before);
    const controls = [done(page), button(page, 'Löschen'), button(page, 'Brett drehen')];
    const settled = await places(page, ...controls);
    for (const say of [sayTheShortest, sayTheLongest]) {
      await say(page);
      expect(await places(page, board)).toEqual(before);
      expect(await places(page, ...controls)).toEqual(settled);
    }

    await button(page, 'Grundstellung').click();
    await done(page).click();
    await expect(canCastle(page)).toHaveCount(4);
    expect(await places(page, board)).toEqual(before);
    await done(page).click();
    await expect(setUp(page)).toBeVisible();
    expect(await places(page, board)).toEqual(before);
  });

  test('with large letters, the board does not move either, and nothing lies on anything else', async ({
    page,
  }) => {
    await openAnalysis(page);
    const place = async () => {
      const found = [];
      for (const times of [1.5, 2]) {
        const shrinkAgain = await enlargeLetters(page, times);
        for (const size of [
          { width: 1280, height: 720 },
          { width: 360, height: 640 },
        ]) {
          await page.setViewportSize(size);
          found.push(await page.locator('cg-board').boundingBox());
        }
        await shrinkAgain();
      }
      return found;
    };
    const before = await place();
    await setUp(page).click();
    expect(await place()).toEqual(before);
    await largeLettersFit(page);

    // Whatever the app says, everything below that stays where it is.
    const below = async () => {
      const found = [];
      for (const [times, width] of [
        [1.25, 390],
        [2, 360],
      ] as const) {
        await page.setViewportSize({ width, height: 844 });
        const shrinkAgain = await enlargeLetters(page, times);
        found.push(await button(page, 'Löschen').boundingBox());
        await shrinkAgain();
      }
      return found;
    };
    await sayTheShortest(page);
    const settled = await below();
    await sayTheLongest(page);
    expect(await below()).toEqual(settled);

    await button(page, 'Grundstellung').click();
    await done(page).click();
    await expect(canCastle(page)).toHaveCount(4);
    expect(await place()).toEqual(before);
    await largeLettersFit(page);
  });
});
