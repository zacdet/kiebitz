import { expect, test, type Locator, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import { begin, play } from '../src/game/game.test-support';
import { TWICE } from '../src/why/ask';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import { ScreenBoard, START } from './support/board';
import { blockEngine, knows, later, replaceEngine, tellLater } from './support/engine';
import {
  afterTwo,
  beginGame,
  findingsFor,
  foolsMate,
  goodMoves,
  longestReason,
  mated,
  sensible,
} from './support/game';
import { looksRight } from './support/look';
import { fillStorage } from './support/progress';
import {
  bringGame,
  openGame,
  reviewedGame,
  skipRest,
  unseenGame,
  veryLongGame,
} from './support/review';
import {
  enlargeLetters,
  isInSight,
  nothingOutside,
  placesOf,
  tabKey,
  tenWindows,
} from './support/window';

const wide = { width: 1280, height: 720 };

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Whoever cannot use a mouse goes through the game with this. It lies on the curve. */
const slider = (page: Page) => page.getByRole('slider');
/** Which move the board or the mouse is at. */
const caption = (page: Page) => page.locator('.caption');
const numbers = (page: Page) => page.locator('tbody').getByRole('row');
const blunders = (page: Page) => page.locator('.blunders').getByRole('button');

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** The one sentence about why a blunder was wrong. */
const reason = (page: Page) => page.locator('.blunders p');

/** Where on the screen such a share of the curve is, from left to right. */
async function onCurve(page: Page, share: number): Promise<[x: number, y: number]> {
  const { x, y, width, height } = (await slider(page).boundingBox())!;
  return [x + share * width, y + height / 2];
}

/** In this game, White gives away a knight, and then a bishop, which hardly matters any more. */
const twoBlunders = 'e2e4 e7e5 g1f3 b8c6 f3g5 d8g5 d2d4 g5g6 c1f4 e5f4';

/** What the real engine finds after one of its moves, after two of them, and so on. */
const found = inOrder(twoBlunders, [
  { cp: -31, moves: 'e7e5 g1f3 b8c6 d2d4 e5d4 f3d4' },
  { cp: 37, moves: 'g1f3 b8c6 d2d4 e5d4 f3d4 g8f6' },
  { cp: -30, moves: 'b8c6 d2d4 e5d4 f3d4 g8f6 d4c6' },
  { cp: 23, moves: 'd2d4 e5d4 f3d4 g8f6 d4c6 b7c6' },
  { cp: 593, moves: 'd8g5 b1c3 g5d8 c3d5 d7d6 f1c4 g8f6 d5f6' },
  { cp: -607, moves: 'd2d4 g5g6 b1c3 e5d4 c3b5 f8d6' },
  { cp: 609, moves: 'g5g6 b1c3 e5d4 c3b5 f8b4 c1d2' },
  { cp: -592, moves: 'b1c3 c6d4 c1e3 f8b4 d1d2 d4c6' },
  { cp: 939, moves: 'e5f4 b1d2 c6d4 f1c4 f8e7 e1g1 g8h6 f1e1' },
  { cp: -891, moves: 'b1c3 f8b4 d1d2 e8f8 e1c1 b4a5' },
]);

function inOrder(moves: string, found: WrittenFinding[]): Record<string, WrittenFinding> {
  return Object.fromEntries(found.map((one, i) => [moves.split(' ', i + 1).join(' '), one]));
}

test('after a game, the player sees on a curve where it has turned', async ({ page }) => {
  await page.setViewportSize(wide);
  const known = goodMoves([foolsMate], {
    f2f3: { cp: 72, moves: 'e7e5 e2e4' },
    'f2f3 e7e5': { cp: -65, moves: 'e2e3 d7d5' },
    'f2f3 e7e5 g2g4': { mate: 1, moves: 'd8h4' },
  });
  await page.clock.install();
  await replaceEngine(page, known, ...findingsFor(foolsMate, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white');
  await play(foolsMate);
  await page.getByRole('link', { name: 'Review' }).click();
  await skipRest(page);

  // It opens where the game has begun.
  await board.shows(START);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await expect(caption(page)).toHaveText('Start of the game Winning chances 51%');
  const description = 'Your winning chances: at the end 0%';
  await expect(page.getByRole('img', { name: description })).toBeVisible();

  // The mouse only says which move it was.
  await page.mouse.move(...(await onCurve(page, 0.75)));
  await expect(caption(page)).toHaveText('2. g4?? Winning chances 2%');
  await board.shows(START);
  await page.mouse.move(...(await onCurve(page, 0.52)));
  await expect(caption(page)).toHaveText('1… e5 Winning chances 44%');
  // A click goes there.
  await page.mouse.down();
  await page.mouse.up();
  await board.shows(afterTwo);
  await page.mouse.move(0, 0);
  await expect(caption(page)).toHaveText('1… e5 Winning chances 44%');
  for (const [key, position, says] of [
    ['ArrowRight', after('f2f3 e7e5 g2g4'), '2. g4?? Winning chances 2%'],
    ['ArrowRight', mated, '2… h4# Winning chances 0%'],
    ['ArrowLeft', after('f2f3 e7e5 g2g4'), '2. g4?? Winning chances 2%'],
  ] as const) {
    await page.keyboard.press(key);
    await board.shows(position);
    await expect(caption(page)).toHaveText(says);
  }
});

test('the counters are as strict with everybody, and the list knows the reasons', async ({
  page,
}) => {
  await replaceEngine(page, goodMoves([twoBlunders], found));
  await openGame(page, play(begin('white'), twoBlunders).resign());
  // Worked out by hand, from the formulas of Lichess.
  await expect(numbers(page)).toHaveText(
    [
      'Accuracy 40% 99%',
      'Opening – –',
      'Middlegame – –',
      'Endgame – –',
      'Inaccuracies 1 0',
      'Mistakes 0 0',
      'Blunders 1 0',
    ],
    { useInnerText: true },
  );
  // The engine finds one after the other, even after all of these numbers are right.
  await expect(blunders(page)).toHaveCount(2);
  const knight = blunders(page).first();
  await expect(knight).toHaveAccessibleName('3. knight g5, This costs material');
  await expect(blunders(page).last()).toHaveAccessibleName('5. bishop f4, This costs material');

  // The board shows it as when a game stops there, and at the end the better move by itself.
  const board = new ScreenBoard(page);
  const before = 'e2e4 e7e5 g1f3 b8c6';
  await knight.dblclick();
  await expect(status(page), 'one click is enough').toHaveText('That was a blunder');
  await board.shows(after(`${before} f3g5`));
  expect(await board.drawings()).toEqual(['g5✗']);
  await page.clock.runFor(1000);
  await expect(status(page)).toHaveText('The opponent’s reply');
  expect(await board.drawings('red')).toEqual(['d8g5']);
  await page.clock.runFor(1200);
  await expect(status(page)).toHaveText('This costs material The opponent’s reply');
  await expect(reason(page)).toHaveText('Your knight gets taken on its new square.');
  const better = 'This costs material\nThe better move';
  await board.watchUntil(async () => (await status(page).innerText()) === better);
  await board.shows(after(before));
  expect(await board.drawings('blue')).toEqual(['d2d4']);
  await expect(reason(page)).toHaveText('Your knight gets taken on its new square.');
  await page.clock.runFor(60_000);
  await expect(status(page), 'it stays').toHaveText(better);

  // The same button ends it, and the game goes on from there.
  await knight.click();
  await expect(status(page)).toHaveText('You have resigned');
  await board.shows(after(`${before} f3g5`));
  expect(await board.drawings()).toEqual([]);
  await expect(reason(page)).toBeHidden();

  // The next time, all of it is there, the reasons as well, and nobody asks the engine.
  await blockEngine(page);
  await page.reload();
  await expect(numbers(page).first()).toHaveText('Accuracy 40% 99%', { useInnerText: true });
  await expect(blunders(page)).toHaveCount(2);
  await expect(page.getByText('Still calculating')).toBeHidden();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the analysis board goes on where the review plays through a blunder', async ({ page }) => {
  const blunder = 'e2e4 e7e5 g1f3 b8c6 f3g5';
  // The opponent has not seen that they could take the knight.
  const careless = `${blunder} g8f6 d2d4 e5d4`;
  const known = {
    ...found,
    [`${blunder} g8f6`]: { cp: 30, moves: 'd2d4 e5d4' },
    [`${blunder} g8f6 d2d4`]: { cp: -30, moves: 'e5d4 d1d4' },
  };
  await replaceEngine(page, goodMoves([careless], known));
  await openGame(page, play(begin('white'), careless).resign());
  const board = new ScreenBoard(page);
  const analyse = page.getByRole('main').getByRole('link', { name: 'Analyse' });
  const moves = page.getByRole('list', { name: 'Moves' }).getByRole('button');
  const backToReview = async () => {
    await page.getByRole('link', { name: 'Review' }).click();
    await expect(caption(page), 'this leads to the blunder').toContainText('3. g5');
  };
  await blunders(page).first().click();
  const reply = after(`${blunder} d8g5`);
  await board.watchUntil((seen) => seen.at(-1) === reply);
  await analyse.click();
  await board.shows(reply);
  await expect(moves).toHaveCount(6);
  await expect(moves.last()).toHaveAccessibleName('queen takes g5, own move');
  const onlyTheGame = async () => {
    await board.shows(after(blunder));
    await expect(moves).toHaveCount(8);
  };
  await button(page, 'Back to the game').click();
  await onlyTheGame();
  // It stays that way for whoever comes back.
  await button(page, 'Start over').click();
  await board.shows(START);
  await page.goBack();
  await onlyTheGame();
  await page.reload();
  await onlyTheGame();
  await backToReview();

  // In the end, the review shows the position before the blunder.
  await blunders(page).first().click();
  const better = 'This costs material\nThe better move';
  await board.watchUntil(async () => (await status(page).innerText()) === better);
  await analyse.click();
  await board.shows(after('e2e4 e7e5 g1f3 b8c6'));
  await expect(moves).toHaveCount(8);
  await backToReview();
});

test('a game from Lichess gets the same numbers, and once they are there, nobody needs the engine', async ({
  page,
}) => {
  await blockEngine(page);
  await openGame(page, reviewedGame('black'));
  await expect(numbers(page)).toHaveText(
    [
      'Accuracy 78% 61%',
      'Opening 94% 95%',
      'Middlegame 59% 38%',
      'Endgame 95% 92%',
      'Inaccuracies 2 2',
      'Mistakes 0 0',
      'Blunders 2 2',
    ],
    { useInnerText: true },
  );
  // After 15, 33 and 40 half-moves, White was at +0.22, −4.82 and −5.55.
  const description =
    'Your winning chances: after the opening 48%, after the middlegame 86%, at the end 89%';
  await expect(page.getByRole('img', { name: description })).toBeVisible();
  await expect(page.getByText('Still calculating')).toBeHidden();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('from the list of games, the keyboard is enough for everything', async ({
  browserName,
  page,
}) => {
  await replaceEngine(page, goodMoves([twoBlunders], found));
  await bringGame(page, play(begin('white'), twoBlunders).resign());
  await page.goto('./#games');
  await page.getByRole('link', { name: 'Lost' }).press('Enter');
  await skipRest(page);

  const toNext = () => page.keyboard.press(tabKey(browserName));
  await page.getByRole('main').getByRole('link', { name: 'Analyse' }).focus();
  await toNext();
  await expect(slider(page)).toBeFocused();
  const valueText = (words: string) =>
    expect(slider(page)).toHaveAttribute('aria-valuetext', words);
  await valueText('Start of the game, Opening, Winning chances 51%');
  const board = new ScreenBoard(page);
  await page.keyboard.press('ArrowRight');
  await board.shows(after('e2e4'));
  await valueText('1. e4, Opening, Winning chances 53%');
  await page.keyboard.press('ArrowDown');
  await board.shows(after(twoBlunders));
  await page.keyboard.press('Home');
  await board.shows(START);

  await expect(blunders(page)).toHaveCount(2);
  await toNext();
  await toNext();
  await expect(blunders(page).last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText('That was a blunder');
  await board.shows(after('e2e4 e7e5 g1f3 b8c6 f3g5 d8g5 d2d4 g5g6 c1f4'));
  await toNext();
  await expect(button(page, 'e4')).toBeFocused();
  await page.keyboard.press('Enter');
  await board.shows(after('e2e4'));
  await expect(status(page)).toHaveText('You have resigned');
});

test('without the engine, the review says that it does not know everything', async ({ page }) => {
  await blockEngine(page);
  await openGame(page, play(begin('white'), twoBlunders).resign());
  await expect(page.getByRole('alert')).toHaveText('The chess engine does not start');
  await expect(page.getByRole('table')).toContainText('Incomplete');
  await expect(page.getByText('None so far')).toBeVisible();
  // The game itself is still there.
  await page.keyboard.press('ArrowDown');
  await new ScreenBoard(page).shows(after(twoBlunders));
  await expect(caption(page)).toHaveText('5… exf4');
});

test('whoever leaves in the middle finds again what was there, and the engine stops', async ({
  page,
}) => {
  const { knows: all } = goodMoves([twoBlunders], found);
  // Nothing is wrong around this one, so a single look at it is enough.
  const open = `${INITIAL_FEN} moves e2e4 e7e5`;
  // What the app tells the engine is only kept until there is another page.
  await page.goto('./#sources');
  const told = await replaceEngine(page, knows({ ...all, [open]: later(all[open] as string) }));
  await openGame(page, play(begin('white'), twoBlunders).resign());
  const table = page.getByRole('table');
  const description = (words: string) => page.getByRole('img', { name: words, exact: true });
  await expect(table).toContainText('Still calculating');
  await expect(description('Your winning chances')).toBeVisible();
  await expect.poll(async () => (await told()).at(-2)).toBe(`position fen ${open}`);

  await page.getByRole('link', { name: 'Your games' }).click();
  await expect.poll(async () => (await told()).at(-1)).toBe('stop');
  await page.getByRole('link', { name: 'Lost' }).click();
  await skipRest(page);
  await expect(table).toContainText('Still calculating');
  await page.keyboard.press('ArrowRight');
  await expect(caption(page)).toHaveText('1. e4 Winning chances 53%');
  await expect.poll(async () => (await told()).at(-2)).toBe(`position fen ${open}`);
  await tellLater(page);
  await expect(table).not.toContainText('Still calculating');
  await expect(numbers(page).first()).toHaveText('Accuracy 40% 99%', { useInnerText: true });
  await expect(description('Your winning chances: at the end 4%')).toBeVisible();
  // It has asked a second time only for what was missing.
  const times = async (position: string) =>
    (await told()).filter((one) => one === `position fen ${position}`).length;
  expect(await times(`${INITIAL_FEN} moves e2e4`)).toBe(1);
  expect(await times(open)).toBe(2);
});

test('without room for what the engine finds, the review is there all the same', async ({
  page,
}) => {
  await page.goto('./#sources');
  const told = await replaceEngine(page, goodMoves([twoBlunders], found));
  await bringGame(page, play(begin('white'), twoBlunders).resign());
  const storage = await page.evaluateHandle(fillStorage);
  await page.goto('./#games/one');
  await skipRest(page);
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await expect(numbers(page).first()).toHaveText('Accuracy 40% 99%', { useInnerText: true });
  await expect(page.getByText('Still calculating')).toBeHidden();
  // Both reasons need another look before and after the move, and those come last.
  const longest = async () => (await told()).filter((one) => one === `go nodes ${TWICE}`);
  await expect.poll(longest).toHaveLength(4);

  // Nothing is lost if there is room again in time.
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await page.getByRole('link', { name: 'Your games' }).click();
  await expect(page.getByRole('link', { name: 'Lost' })).toBeVisible();
  await blockEngine(page);
  await page.reload();
  await page.getByRole('link', { name: 'Lost' }).click();
  await expect(numbers(page).first()).toHaveText('Accuracy 40% 99%', { useInnerText: true });
  await expect(page.getByText('Still calculating')).toBeHidden();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('a blunder that was taken back is in the list as well, but does not count', async ({
  page,
}) => {
  const before = 'e2e4 e7e5 g1f3 b8c6';
  const rest = 'f1b5 a7a6';
  await replaceEngine(page, goodMoves([`${before} ${rest}`], found));
  const blundered = play(begin('white'), `${before} f3g5 d8g5`);
  await openGame(page, play(blundered.takeBack(), rest).resign());
  const blunder = blunders(page);
  await expect(blunder).toHaveAccessibleName('3. knight g5, This costs material, Taken back');
  await expect(numbers(page).last()).toHaveText('Blunders 0 0', { useInnerText: true });

  const board = new ScreenBoard(page);
  await blunder.click();
  await expect(status(page)).toHaveText('That was a blunder');
  await board.shows(after(`${before} f3g5`));
  // It has never been in the rest of the game, which goes on from the position before it.
  await blunder.click();
  await board.shows(after(before));
  await page.keyboard.press('ArrowRight');
  await board.shows(after(`${before} f1b5`));
});

/** What scrolls around the blunders and around the moves. In some windows, that is the same. */
const around = (locator: Locator) =>
  locator.evaluateHandle((element) => {
    const isScrolling = (one: Element) =>
      getComputedStyle(one).overflowY === 'auto' && one.scrollHeight > one.clientHeight;
    let one = element.parentElement!;
    while (!isScrolling(one) && one !== document.body) one = one.parentElement!;
    return one;
  });

test('the list always shows the move on the board, also in a window of another size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 790 });
  await blockEngine(page);
  await openGame(page, unseenGame());
  const moves = page.getByRole('list', { name: 'Moves' }).getByRole('button');
  for (const ply of [80, 3, 40]) {
    await slider(page).fill(`${ply}`);
    await expect(moves.nth(ply - 1)).toHaveAttribute('aria-current');
    await isInSight(moves.nth(ply - 1));
  }
  for (const [width, height] of [
    [360, 640],
    [590, 758],
    [1280, 688],
    [360, 640],
    [800, 790],
  ] as const) {
    await page.setViewportSize({ width, height });
    await isInSight(moves.nth(39));
  }
});

test('whoever opens a game in the middle sees that move in the list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 688 });
  await blockEngine(page);
  await openGame(page, unseenGame());
  await page.goto('./#games/one/70');
  const move = page.getByRole('list', { name: 'Moves' }).getByRole('button').nth(69);
  await expect(move).toHaveAttribute('aria-current');
  await isInSight(move);
});

test('on a phone, the curve stays in front of the list, and nothing moves before one sees the moves', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await blockEngine(page);
  await openGame(page, unseenGame());
  const moves = page.getByRole('list', { name: 'Moves' }).getByRole('button');
  const list = await around(moves.first());
  await page.keyboard.press('ArrowRight');
  await expect(caption(page)).toContainText('1. ');
  expect(await list.evaluate(({ scrollTop }) => scrollTop)).toBe(0);
  await moves.last().scrollIntoViewIfNeeded();
  for (const ply of [80, 3, 40]) {
    await slider(page).fill(`${ply}`);
    await expect(moves.nth(ply - 1)).toHaveAttribute('aria-current');
    await isInSight(moves.nth(ply - 1));
    expect(await list.evaluate(inFrontOfCurve), `after ${ply} half-moves`).toEqual([]);
  }
});

/** What lies on the curve. The small pieces of the moves have a layer of their own. */
function inFrontOfCurve(list: Element): string[] {
  const head = list.querySelector('.head')!;
  const { left, right, top, bottom } = head.getBoundingClientRect();
  const found = new Set<string>();
  // At the right edge, WebKit finds the scroll bar of the list, even if nobody sees it.
  for (let x = left + 1; x < right - 24; x += 4) {
    for (let y = top + 1; y < bottom; y += 4) {
      const inFront = document.elementFromPoint(x, y)!;
      if (!head.contains(inFront)) found.add(inFront.tagName);
    }
  }
  return [...found];
}

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? 'with a finger' : 'with a mouse', () => {
    test.use({ hasTouch });

    test('after a very long game with ten blunders, only the lists scroll', async ({ page }) => {
      test.slow();
      await blockEngine(page);
      await openGame(page, veryLongGame());
      const board = page.locator('cg-board');
      const moves = page.getByRole('list', { name: 'Moves' }).getByRole('button');
      await expect(blunders(page)).toHaveCount(10);
      await expect(moves).toHaveCount(200);
      for (const { width, height } of tenWindows) {
        await test.step(`${width} x ${height}`, async () => {
          await page.setViewportSize({ width, height });
          await expect(() => nothingOutside(page)).toPass({ timeout: 2_000 });
          await expect(board).toBeInViewport({ ratio: 1 });
          const before = await board.boundingBox();
          for (const i of [9, 0, 5]) {
            const blunder = blunders(page).nth(i);
            await blunder.click();
            await expect(blunder).toHaveAttribute('aria-pressed', 'true');
            // None of the sentences there is longer.
            await reason(page).evaluate((one, text) => (one.textContent = text), longestReason);
            await isInSight(blunder);
            await isInSight(reason(page));
            const move = page.locator('ol button[aria-current]');
            // In these windows, the moves have a list of their own.
            if (width >= 41 * 16 && width > height) await isInSight(move);
            await blunder.click();
          }
          await page.getByRole('link', { name: 'Analyse' }).last().scrollIntoViewIfNeeded();
          expect(await page.evaluate(() => scrollY)).toBe(0);
          expect(await board.boundingBox()).toEqual(before);
        });
      }
    });
  });
}

for (const hasTouch of [false, true]) {
  for (const hasFailed of [false, true]) {
    const what = `${hasTouch ? 'with a finger' : 'with a mouse'}${hasFailed ? ', with both warnings' : ''}`;
    test.describe(what, () => {
      test.use({ hasTouch, locale: 'de-DE' });

      test('not even the longest message about a blunder moves anything', async ({ page }) => {
        if (hasFailed) await blockEngine(page);
        else await replaceEngine(page, goodMoves([twoBlunders], found));
        // Everything in the very long game is calculated, so nobody misses the engine there.
        await openGame(page, hasFailed ? unseenGame() : veryLongGame());
        if (hasFailed) await expect(page.getByRole('alert')).toBeVisible();
        const all = page.locator('cg-board, .buttons button, .buttons a, .tools .curve, .side');
        for (const { width, height } of tenWindows) {
          await test.step(`${width} x ${height}`, async () => {
            await page.setViewportSize({ width, height });
            await page.evaluate(() => new Promise(requestAnimationFrame));
            const places = () =>
              all.evaluateAll((some) =>
                some.map((one) => {
                  const { x, y, width, height } = one.getBoundingClientRect();
                  return [one.className, x, y, width, height].join(' ');
                }),
              );
            const before = await places();
            const wasThere = await page.locator('.message').evaluate((message, hasFailed) => {
              const html = message.innerHTML;
              message.querySelector('[role=status]')!.innerHTML =
                '<b>Deine Stellung wird schlechter</b><small>\nSo kann es weitergehen</small>';
              const warning = message.querySelector('[role=alert]');
              if (hasFailed) {
                const other = warning!.cloneNode() as Element;
                other.textContent = 'Nicht gespeichert';
                warning!.after(other);
              }
              return html;
            }, hasFailed);
            expect(await places()).toEqual(before);
            await page
              .locator('.message')
              .evaluate((message, html) => (message.innerHTML = html), wasThere);
          });
        }
      });
    });
  }
}

test('on a phone with very large letters, the list shows the reason', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await blockEngine(page);
  await openGame(page, veryLongGame());
  await enlargeLetters(page);
  for (const i of [9, 0]) {
    const blunder = blunders(page).nth(i);
    await blunder.click();
    await expect(blunder).toHaveAttribute('aria-pressed', 'true');
    await expect(reason(page)).not.toBeEmpty();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(0))));
    // At least its first line
    await expect(async () => {
      const isSeen = await reason(page).evaluate((one) => {
        const range = document.createRange();
        range.selectNodeContents(one);
        const { left, top, bottom } = range.getClientRects()[0]!;
        return [top + 1, bottom - 1].every((y) =>
          one.contains(document.elementFromPoint(left + 1, y)),
        );
      });
      expect(isSeen).toBe(true);
    }).toPass({ timeout: 2_000 });
    await blunder.click();
  }
});

test('on the chosen line, “Taken back” is easy to read', async ({ page }) => {
  await blockEngine(page);
  await openGame(page, veryLongGame());
  const blunder = blunders(page).filter({ hasText: 'Taken back' }).first();
  await blunder.click();
  await expect(blunder).toHaveAttribute('aria-pressed', 'true');
  await looksRight(page);
});

for (const [what, says] of [
  ['once everything is calculated', undefined],
  ['without the engine', 'The chess engine does not start'],
  ['without room for what the engine finds', 'Not saved'],
] as const) {
  test(`nothing moves the board, the steps or the curve: ${what}`, async ({ page }) => {
    await page.goto('./#sources');
    await replaceEngine(page, goodMoves([twoBlunders], found));
    if (what === 'without the engine') await blockEngine(page);
    await bringGame(page, play(begin('white'), twoBlunders).resign());
    if (says === 'Not saved') await page.evaluateHandle(fillStorage);
    await page.goto('./#games/one');
    await slider(page).waitFor();
    const places = async () => {
      const all: unknown[] = [];
      for (const { width, height } of tenWindows) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(requestAnimationFrame));
        for (const one of [page.locator('cg-board'), button(page, 'Forward'), slider(page)]) {
          all.push([`${width} x ${height}`, await one.boundingBox()]);
        }
      }
      return all;
    };
    // The engine still rests.
    await expect(page.getByRole('alert')).toBeHidden();
    const before = await places();
    await page.clock.fastForward(1000);
    await expect(page.getByText('Still calculating')).toBeHidden();
    if (says) await expect(page.getByRole('alert')).toHaveText(says);
    else await expect(blunders(page)).toHaveCount(2);
    expect(await places()).toEqual(before);
  });
}

test('there is a review even if nobody has made a move', async ({ page }) => {
  await replaceEngine(page, goodMoves(['e2e4']));
  await openGame(page, begin('black').resign());
  await expect(status(page)).toHaveText('You have resigned');
  await expect(caption(page)).toHaveText('Start of the game Winning chances 49%');
  await expect(page.getByText('None in this game')).toBeVisible();
});

test('after a look at the review, the player can take back a move and play on', async ({
  page,
}) => {
  const [first, other] = ['e2e4 e7e5', 'd2d4 d7d5'];
  const known = goodMoves([first, other]);
  await page.clock.install();
  await replaceEngine(page, known, ...findingsFor(first, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white');
  await play(first);
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await page.getByRole('link', { name: 'Review' }).click();
  await skipRest(page);
  await expect(page.getByText('None in this game')).toBeVisible();
  // At the end, the review unloads the engine. So the rest of the game starts another one.
  await replaceEngine(page, known, ...findingsFor(other, 'black'));
  await page.goBack();
  await button(page, 'Take back').click();
  await board.shows(START);
  await play(other);

  await page.reload();
  await button(page, 'Go on with the game').click();
  await board.shows(after(other));
  await expect(status(page)).toHaveText('It is your turn');
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('everything fits while the board plays through a blunder, and nothing moves', async ({
    page,
  }) => {
    // It looks at every step in many windows.
    test.slow();
    await replaceEngine(page, goodMoves([twoBlunders], found));
    await openGame(page, play(begin('white'), twoBlunders).resign());
    await expect(numbers(page).first()).toHaveText('Genauigkeit 40 % 99 %', { useInnerText: true });
    const all = page.locator('cg-board, .buttons button, .side');
    const inReview = () => placesOf(page, '#games/…, a review', all);
    const places = await inReview();

    await page.mouse.click(...(await onCurve(page, 0.5)));
    const board = new ScreenBoard(page);
    await board.shows(after('e2e4 e7e5 g1f3 b8c6 f3g5'));
    await expect(caption(page)).toHaveText('3. g5?? Gewinnchance 10 %');

    await expect(blunders(page)).toHaveCount(2);
    await blunders(page).last().click();
    await expect(status(page)).toHaveText('Das war ein Blunder');
    // The list scrolls by itself as far as it takes to see what it says about this one.
    await expect(reason(page)).toBeInViewport({ ratio: 1 });
    const heights = () =>
      page.locator('.blunders li').evaluateAll((all) => all.map((one) => one.clientHeight));
    const before = await heights();
    await board.watchUntil(
      async () => (await status(page).innerText()) === 'Das kostet Material\nDer bessere Zug',
    );
    // None of the sentences there is longer.
    await expect(reason(page)).toHaveText('Dein Läufer wird auf dem neuen Feld geschlagen.');
    await reason(page).evaluate((one, text) => (one.textContent = text), longestReason);
    expect(await heights()).toEqual(before);
    expect(await inReview()).toEqual(places);
  });
});
