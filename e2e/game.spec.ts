import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import { Line } from '../src/board/line';
import { move } from '../src/game/game.test-support';
import de from '../src/i18n/de/game';
import { ScreenBoard, START } from './support/board';
import { blockEngine, later, replaceEngine, tellLater } from './support/engine';
import { beginGame, findingsFor, games, sitDown, useLot } from './support/game';
import { suggestsSomething } from './support/home';
import { keepStorageBusy } from './support/progress';
import { enlargeLetters, everythingFits, largeLettersFit } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });

/** The easier opponents may make any move, whatever the engine finds. This one makes the best. */
const sensible = 5;

/** With this game, White loses as fast as possible. */
const foolsMate = 'f2f3 e7e5 g2g4 d8h4';
const afterTwo = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR';

for (const { opponent, player, least, lot, moves } of games) {
  const count = moves.split(' ').length;
  // Every opponent plays in both browsers, in one of them with White and in the other with Black.
  const browser = (opponent % 2 === 0) === (player === 'white') ? 'webkit' : 'chromium';
  test(`a whole game of ${count} half-moves against opponent ${opponent}, with ${player}`, async ({
    browserName,
    page,
  }) => {
    test.skip(browserName !== browser, 'The other browser plays it');
    if (opponent === 8) {
      // It looks at a million positions for every move. On GitHub, five seconds may not be enough.
      test.slow();
      test.skip(!!least, '`pnpm mac:check` plays it');
    }
    await useLot(page, lot);
    const { board, play } = await beginGame(page, opponent, player);
    if (opponent === 8) board.patience = 15_000;
    await play(moves);
    await expect(status(page)).toHaveText(`Checkmate, opponent ${opponent} has won`);
    await expect(button(page, 'Another game')).toBeVisible();
  });
}

test('the player can win as well', async ({ page }) => {
  await replaceEngine(page, ...findingsFor(foolsMate, 'white'));
  const { play } = await beginGame(page, sensible, 'black');
  await play(foolsMate);
  await expect(status(page)).toHaveText('Checkmate, you have won');
});

test('nobody wins when the same position is there for the third time', async ({ page }) => {
  const moves = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8';
  await replaceEngine(page, ...findingsFor(moves, 'black'));
  const { play } = await beginGame(page, sensible, 'white');
  await play(moves);
  await expect(status(page)).toHaveText('Draw: the same position three times');
});

test('a move can be taken back even after the end, and then the opponent plays the same again', async ({
  page,
}) => {
  const { lot, moves, opponent } = games.find(({ player }) => player === 'white')!;
  const { position } = Line.fromStart()
    .play(move('f2f3'))
    .play(move(moves.split(' ')[1]!));
  await useLot(page, lot);
  const { board, play } = await beginGame(page, opponent, 'white');
  const takeBack = button(page, 'Take back');
  await expect(takeBack).toBeDisabled();
  await play(moves);
  const mated = `Checkmate, opponent ${opponent} has won`;
  await expect(status(page)).toHaveText(mated);
  await takeBack.click();
  await board.shows(makeBoardFen(position.board));
  await expect(status(page)).toHaveText('It is your turn');
  await board.play('g2g4');
  await expect(status(page)).toHaveText(mated);

  await takeBack.click();
  await takeBack.click();
  await board.shows(START);
  await expect(takeBack).toBeDisabled();
});

test('whoever resigns is asked once, and can analyse the position after that', async ({ page }) => {
  await replaceEngine(page, ...findingsFor('f2f3 e7e5 g2g3 d7d5', 'black'));
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  const resign = async () => {
    await button(page, 'Resign').click();
    await expect(status(page)).toHaveText('Do you want to resign?');
  };
  await resign();
  await button(page, 'Play on').click();
  await expect(status(page)).toHaveText('It is your turn');
  await resign();
  // A move is an answer as well.
  await board.play('g2g3');
  const afterFour = 'rnbqkbnr/ppp2ppp/8/3pp3/8/5PP1/PPPPP2P/RNBQKBNR';
  await board.shows(afterFour);
  await expect(status(page)).toHaveText('It is your turn');
  await resign();
  await button(page, 'Yes, resign').click();
  await expect(status(page)).toHaveText('You have resigned');

  await page.getByRole('link', { name: 'Analyse' }).click();
  await expect(page.getByRole('heading', { name: 'Best moves for White' })).toBeVisible();
  await board.shows(afterFour);
  await page.goBack();
  await expect(status(page)).toHaveText('You have resigned');
  await button(page, 'Another game').click();
  await board.shows(START);
  await expect(button(page, `Opponent ${sensible}`)).toHaveAttribute('aria-pressed', 'true');
});

test('if the opponent gives mate before the player has said whether they resign, nobody asks again', async ({
  page,
}) => {
  const [first, mate] = findingsFor(foolsMate, 'black');
  await replaceEngine(page, first, later(mate!));
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  await board.play('g2g4');
  await button(page, 'Resign').click();
  await expect(status(page)).toHaveText('Do you want to resign?');
  await tellLater(page);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await button(page, 'Take back').click();
  await expect(status(page)).toHaveText('It is your turn');
});

test('the game waits for a player who looks at something else', async ({ page }) => {
  const [first] = findingsFor(foolsMate, 'black');
  await replaceEngine(page, first, first);
  const { board } = await beginGame(page, sensible, 'white');
  await board.play('f2f3');
  await button(page, 'Resign').click();
  await expect(status(page)).toHaveText('Do you want to resign?');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Play' }).click();
  await board.shows(afterTwo);
  await expect(status(page)).toHaveText('It is your turn');
});

test('a game begins at once, even if the storage has become busy', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#play');
  await expect(button(page, 'Begin the game')).toBeVisible();
  await page.evaluateHandle(keepStorageBusy);
  // Now nothing can happen that only comes after a while.
  await stopClock(page);
  await button(page, 'Begin the game').click();
  await expect(status(page)).toHaveText('It is your turn');
});

test('if the storage does not answer, a game begins without it, and only one', async ({ page }) => {
  // The opponent of a second game would get what this one needs.
  await replaceEngine(page, ...findingsFor(foolsMate, 'white'));
  await openWithBusyStorage(page);
  await button(page, `Opponent ${sensible}`).click();
  await button(page, 'Black').click();
  await button(page, 'Begin the game').dblclick();
  await sitDown(page, 'black').play(foolsMate);
  await expect(status(page)).toHaveText('Checkmate, you have won');
});

test('whoever leaves before a game can begin has begun none', async ({ page }) => {
  await page.clock.install();
  await openWithBusyStorage(page);
  await stopClock(page);
  await button(page, 'Begin the game').click();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.clock.runFor(5000);
  await page.getByRole('link', { name: 'Play' }).click();
  await expect(button(page, 'Begin the game')).toBeVisible();
});

test('in a low window, the board is there to see when a game begins', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 400 });
  await page.goto('./#play');
  // It scrolls down to the button.
  await button(page, 'Begin the game').click();
  await expect(button(page, 'Resign')).toBeAttached();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('its code is only loaded when somebody opens the page, and with a new page if that fails', async ({
  page,
}) => {
  const itsCode = /\/GameBoard-[^/]*\.js$/;
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.route(itsCode, (route) => route.abort());
  await page.goto('./#start');
  await suggestsSomething(page);
  await page.waitForLoadState('networkidle');
  expect(asked.filter((url) => itsCode.test(url))).toEqual([]);

  await page.getByRole('link', { name: 'Play' }).click();
  await expect(page.getByRole('alert')).toHaveText('The board could not be loaded');
  await page.unroute(itsCode);
  // Some browsers would never ask for it again on the same page.
  const newPage = page.waitForEvent('load');
  await button(page, 'Try again').click();
  await newPage;
  await expect(button(page, 'Begin the game')).toBeVisible();
});

test('without the engine, the player learns why nothing happens, and can try again', async ({
  page,
}) => {
  await blockEngine(page);
  const { board } = await beginGame(page, sensible, 'white');
  await board.play('f2f3');
  await expect(status(page)).toHaveText('The chess engine does not start');
  await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
  await button(page, 'Try again').click();
  await board.shows(afterTwo);
  await expect(status(page)).toHaveText('It is your turn');
});

test('the second click of a double click does nothing else', async ({ page }) => {
  await replaceEngine(page, ...findingsFor(foolsMate, 'white'));
  await page.goto('./#play');
  await button(page, `Opponent ${sensible}`).click();
  await button(page, 'Black').click();
  await button(page, 'Begin the game').dblclick();
  await expect(status(page)).toHaveText('It is your turn');
  const board = new ScreenBoard(page);
  board.bottom = 'black';
  await board.play('e7e5');
  await button(page, 'Resign').dblclick();
  await expect(status(page)).toHaveText('Do you want to resign?');
  await button(page, 'Yes, resign').dblclick();
  await expect(status(page)).toHaveText('You have resigned');
  // After that, the choice of the other colour is where the mouse is.
  await button(page, 'Another game').dblclick();
  await expect(button(page, 'Begin the game')).toBeVisible();
  await expect(button(page, 'Black')).toHaveAttribute('aria-pressed', 'true');
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('everything fits and stays in its place, from the choice to the end', async ({ page }) => {
    // It looks at every step in many windows.
    test.slow();
    await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
    await page.goto('./#play');
    const all = page.locator('cg-board, .choices button');
    const [board] = await placesOf(page, all);

    await button(page, 'Partie beginnen').click();
    await expect(status(page)).toHaveText('Du bist am Zug');
    const places = await placesOf(page, all);
    expect(places[0]).toEqual(board);
    await new ScreenBoard(page).play('f2f3');
    await expect(status(page)).toHaveText('Du bist am Zug');
    await button(page, 'Aufgeben').click();
    await expect(status(page)).toHaveText('Willst du aufgeben?');
    expect(await placesOf(page, all)).toEqual(places);

    await button(page, 'Ja, aufgeben').click();
    await expect(button(page, 'Noch eine Partie')).toBeVisible();
    // None of the texts there is longer.
    await status(page).evaluate((one, text) => (one.textContent = text), de.fiftyMoves);
    expect(await placesOf(page, all)).toEqual(places);
  });

  test('with large letters, no colour is torn apart, and none sticks out', async ({ page }) => {
    await page.goto('./#play');
    const colours = page.getByRole('group', { name: 'Deine Farbe' });
    await expect(colours).toBeVisible();
    await enlargeLetters(page);
    const lines = await colours.getByRole('button', { name: 'Schwarz' }).evaluate((black) => {
      const text = document.createRange();
      text.selectNodeContents(black);
      return text.getClientRects().length;
    });
    expect(lines).toBe(1);
    expect(await colours.evaluate((all) => all.scrollWidth - all.clientWidth)).toBe(0);
  });

  test('everything fits when the engine does not start', async ({ page }) => {
    await blockEngine(page);
    await page.goto('./#play');
    await button(page, 'Schwarz').click();
    await button(page, 'Partie beginnen').click();
    await expect(button(page, 'Noch einmal versuchen')).toBeVisible();
    await placesOf(page, status(page));
  });
});

/** Opens the page when nobody gets anything from the storage any more. */
async function openWithBusyStorage(page: Page): Promise<void> {
  await page.goto('./#start');
  await suggestsSomething(page);
  await page.evaluateHandle(keepStorageBusy);
  await page.getByRole('link', { name: 'Play' }).click();
}

const stopClock = async (page: Page) =>
  page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

/**
 * Checks that all of the page fits, also with larger letters. Returns where each of these things is
 * in a wide window and on a phone.
 */
async function placesOf(page: Page, things: Locator) {
  await everythingFits(page);
  await largeLettersFit(page);
  const places: unknown[][] = [];
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    // A large board becomes smaller in the first frame.
    await page.evaluate(() => new Promise(requestAnimationFrame));
    for (const [i, thing] of (await things.all()).entries()) {
      (places[i] ??= []).push(await thing.boundingBox());
    }
  }
  return places;
}
