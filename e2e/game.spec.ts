import { expect, test, type Page } from '@playwright/test';
import de from '../src/i18n/de/game';
import { ScreenBoard, START } from './support/board';
import { blockEngine, later, replaceEngine, tellLater } from './support/engine';
import {
  afterTwo,
  beginGame,
  findingsFor,
  foolsMate,
  games,
  inGame,
  sensible,
  sitDown,
} from './support/game';
import { suggestsSomething } from './support/home';
import { keepStorageBusy } from './support/progress';
import { isCalled, tab } from './support/tabs';
import { enlargeLetters, placesOf } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });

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
    const { board, play } = await beginGame(page, opponent, player, { lot });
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
  const { lot, moves, opponent } = games.find(({ moves }) => moves === foolsMate)!;
  const { board, play } = await beginGame(page, opponent, 'white', { lot });
  const takeBack = button(page, 'Take back');
  await expect(takeBack).toBeDisabled();
  await play(moves);
  const mated = `Checkmate, opponent ${opponent} has won`;
  await expect(status(page)).toHaveText(mated);
  await takeBack.click();
  await board.shows(afterTwo);
  await expect(status(page)).toHaveText('It is your turn');
  await board.play('g2g4');
  await expect(status(page)).toHaveText(mated);

  await takeBack.click();
  await takeBack.click();
  await board.shows(START);
  await expect(takeBack).toBeDisabled();
});

test('whoever resigns is asked once, and can analyse the last position after that', async ({
  page,
}) => {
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

  // The review starts the engine anew, and what the opponent needed is of no use to it.
  await replaceEngine(page);
  await page.getByRole('link', { name: 'Review' }).click();
  await button(page, 'To the end').click();
  await board.shows(afterFour);
  await page.getByRole('main').getByRole('link', { name: 'Analyse' }).click();
  await expect(page.getByRole('heading', { name: 'Best moves for White' })).toBeVisible();
  await board.shows(afterFour);
  await page.goBack();
  await expect(status(page)).toHaveText('You have resigned');
  await page.goBack();
  await button(page, 'Another game').click();
  // Whoever has lost gets an easier one.
  await expect(button(page, 'Opponent 3')).toHaveAttribute('aria-pressed', 'true');
});

test('whoever holds the key down on “Yes, resign” does not take that back', async ({ page }) => {
  await replaceEngine(page, ...findingsFor('f2f3 e7e5', 'black'));
  const { play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  await button(page, 'Resign').press('Enter');
  await button(page, 'Yes, resign').focus();
  // Every further one is a repetition.
  for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(status(page)).toHaveText('You have resigned');
  await expect(button(page, 'Take back')).toBeEnabled();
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
  await tab(page, 'Practise').click();
  await isCalled(page, 'Practise');
  await tab(page, 'Play').click();
  await board.shows(afterTwo);
  await expect(status(page)).toHaveText('It is your turn');
});

test('a game begins at once, even if the storage has become busy', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#play');
  await expect(button(page, 'Play normally')).toBeVisible();
  await page.evaluateHandle(keepStorageBusy);
  // Now nothing can happen that only comes after a while.
  await stopClock(page);
  await button(page, 'Play normally').click();
  await expect(status(page)).toHaveText('It is your turn');
});

test('if the storage does not answer, a game begins without it, and only one', async ({ page }) => {
  // The opponent of a second game would get what this one needs.
  await replaceEngine(page, ...findingsFor(foolsMate, 'white'));
  await openWithBusyStorage(page);
  await button(page, `Opponent ${sensible}`).click();
  await button(page, 'Black').click();
  await button(page, 'Play normally').dblclick();
  await sitDown(page, 'black').play(foolsMate);
  await expect(status(page)).toHaveText('Checkmate, you have won');
});

test('before a game, there are two equal buttons in colour, and Enter begins none', async ({
  page,
}) => {
  await page.goto('./#play');
  const both = [button(page, 'Play normally'), button(page, 'Stop at blunders')];
  const looks = await Promise.all(
    both.map((one) =>
      one.evaluate((it) => {
        const { backgroundColor, color, fontWeight, height } = getComputedStyle(it);
        return { backgroundColor, color, fontWeight, height };
      }),
    ),
  );
  expect(looks[0]).toEqual(looks[1]);
  await expect(page.locator('cg-board')).toHaveCount(0);
  await page.keyboard.press('Enter');
  // With large letters, one of them may be in sight without the other.
  await page.setViewportSize({ width: 360, height: 640 });
  const shrinkAgain = await enlargeLetters(page);
  const [first, second] = both;
  await second!.evaluate((one) => {
    const [here, tabs] = [one, document.querySelector('nav')!].map((it) => {
      const { top, bottom } = it.getBoundingClientRect();
      return (top + bottom) / 2;
    });
    scrollBy(0, here! - tabs!);
  });
  await expect(first!).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await shrinkAgain();
  // Nothing happens. If a game began, this would lead to its board.
  await tab(page, 'Start').click();
  await suggestsSomething(page);
  await tab(page, 'Play').click();
  await expect(both[0]!).toBeVisible();
  // Whoever has chosen one of them with the keyboard means it.
  await both[1]!.press('Enter');
  await expect(status(page)).toHaveText('It is your turn');
});

test('the first thing on the board is the starting position', async ({ page }) => {
  await page.goto('./#play');
  await expect(button(page, 'Black')).toBeVisible();
  // In every frame from the click on: how many pieces there are, once there is a board
  const seen = await page.evaluateHandle(() => {
    const seen: number[] = [];
    const look = () => {
      if (document.querySelector('.frame, cg-board')) {
        seen.push(document.querySelectorAll('cg-board piece').length);
      }
      if (seen.length < 10) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  await button(page, 'Play normally').click();
  await expect.poll(() => seen.evaluate(({ length }) => length)).toBe(10);
  expect(await seen.evaluate((all) => all)).toEqual(Array(10).fill(32));
  await new ScreenBoard(page).shows(START);
});

test('whoever leaves before a game can begin has begun none', async ({ page }) => {
  await page.clock.install();
  await openWithBusyStorage(page);
  await stopClock(page);
  await button(page, 'Play normally').click();
  await tab(page, 'Start').click();
  await page.clock.runFor(5000);
  await page.clock.resume();
  await tab(page, 'Play').click();
  await expect(button(page, 'Play normally')).toBeVisible();
});

test('in a low window, the board is there to see when a game begins', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 400 });
  await page.goto('./#play');
  // It scrolls down to the button.
  await button(page, 'Play normally').click();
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

  await tab(page, 'Play').click();
  await expect(page.getByRole('alert')).toHaveText('The board could not be loaded');
  await page.unroute(itsCode);
  // Some browsers would never ask for it again on the same page.
  const newPage = page.waitForEvent('load');
  await button(page, 'Try again').click();
  await newPage;
  await expect(button(page, 'Play normally')).toBeVisible();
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
  await button(page, 'Play normally').dblclick();
  await expect(status(page)).toHaveText('It is your turn');
  const board = new ScreenBoard(page);
  board.bottom = 'black';
  await board.play('e7e5');
  await button(page, 'Resign').dblclick();
  await expect(status(page)).toHaveText('Do you want to resign?');
  await button(page, 'Yes, resign').dblclick();
  await expect(status(page)).toHaveText('You have resigned');
  // After that, something else is where the mouse is.
  await button(page, 'Another game').dblclick();
  await expect(button(page, 'Play normally')).toBeVisible();
  await expect(button(page, 'Black')).toHaveAttribute('aria-pressed', 'true');
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('everything fits and stays in its place, from the choice to the end', async ({ page }) => {
    // It looks at every step in many windows.
    test.slow();
    await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
    await page.goto('./#play');
    await button(page, 'Normal spielen').click();
    await expect(status(page)).toHaveText('Du bist am Zug');
    // Whatever else comes, these three are there from the start.
    const always = async () => (await placesOf(page, '#play, a game', inGame(page))).slice(0, 3);
    const places = await always();
    expect(places).toHaveLength(3);
    await new ScreenBoard(page).play('f2f3');
    await expect(status(page)).toHaveText('Du bist am Zug');
    await button(page, 'Aufgeben').click();
    await expect(status(page)).toHaveText('Willst du aufgeben?');
    expect(await always()).toEqual(places);

    await button(page, 'Ja, aufgeben').click();
    await expect(button(page, 'Noch eine Partie')).toBeVisible();
    // None of the texts there is longer.
    await status(page).evaluate((one, text) => (one.textContent = text), de.fiftyMoves);
    expect(await always()).toEqual(places);
  });

  test('with large letters, no colour is torn apart, and none sticks out', async ({ page }) => {
    await page.goto('./#play');
    const colours = page.getByRole('group', { name: 'Deine Farbe' });
    await expect(colours).toBeVisible();
    await enlargeLetters(page);
    const lines = await colours.getByRole('button', { name: 'Schwarz' }).evaluate((black) => {
      const text = document.createRange();
      text.selectNodeContents(black.querySelector('span')!.firstChild!);
      return text.getClientRects().length;
    });
    expect(lines).toBe(1);
    expect(await colours.evaluate((all) => all.scrollWidth - all.clientWidth)).toBe(0);
  });

  test('everything fits when the engine does not start', async ({ page }) => {
    await blockEngine(page);
    await page.goto('./#play');
    await button(page, 'Schwarz').click();
    await button(page, 'Normal spielen').click();
    await expect(button(page, 'Noch einmal versuchen')).toBeVisible();
    await placesOf(page, '#play, a game', status(page));
  });
});

/** Opens the page when nobody gets anything from the storage any more. */
async function openWithBusyStorage(page: Page): Promise<void> {
  // After this, there is a storage for games as well.
  await page.goto('./#play');
  await expect(button(page, 'Play normally')).toBeVisible();
  await page.goto('./#start');
  await suggestsSomething(page);
  await page.evaluateHandle(keepStorageBusy);
  await tab(page, 'Play').click();
  // The page waits for the storage as well, but only for a second.
  await expect(button(page, 'Play normally')).toBeVisible();
}

const stopClock = async (page: Page) =>
  page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
