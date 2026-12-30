import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import { analysisOf } from '../src/game/place';
import { named, pathOf } from '../src/image/screenshots.test-support';
import { hand, isRead, moves, openWith, status } from './support/analysis';
import { ScreenBoard, START } from './support/board';
import { replaceEngine } from './support/engine';
import { drawFrame } from './support/picture';
import { bringGame, reviewedGame } from './support/review';
import { arrow, tab } from './support/tabs';
import { pressBack } from './support/window';

// From setting up a position, the arrow and the button of the browser lead back one step, and the tab
// all the way. Whatever was on the analysis board before is still there.

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const canCastle = (page: Page) => page.getByRole('checkbox');

interface Begun {
  board: ScreenBoard;
  shown: string;
  count: number;
}

/** What may be on the analysis board. In each of these positions, somebody can still castle. */
const beginnings: Record<string, (page: Page) => Promise<Begun>> = {
  'an empty board': async (page) => {
    await page.goto('./#sources');
    await replaceEngine(page);
    await page.goto('./#analysis');
    return { board: new ScreenBoard(page), shown: START, count: 0 };
  },
  'some moves': async (page) => {
    const { board } = await openWith(page, `${START} w KQkq - 0 1`);
    await board.play('e2e4 e7e5');
    await page.keyboard.press('ArrowLeft');
    return { board, shown: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR', count: 2 };
  },
  'a position from an address': async (page) => {
    const shown = '4k2r/4p3/8/8/8/8/4P3/4K3';
    const { board } = await openWith(page, `${shown} w k - 0 1`);
    return { board, shown, count: 0 };
  },
  'a game': async (page) => {
    const game = reviewedGame('black');
    await replaceEngine(page);
    await bringGame(page, game);
    await page.goto(`./${analysisOf({ id: 'one', ply: 5 })}`);
    const board = new ScreenBoard(page);
    board.bottom = 'black';
    const shown = makeBoardFen(game.line.at(5).position.board);
    return { board, shown, count: game.line.ply };
  },
};

const paste = async (page: Page, name: string) => {
  await hand(page, 'paste', readFileSync(pathOf(named(name))));
  await isRead(page);
};

const areThere = (page: Page) => expect(button(page, 'Clear board')).toBeVisible();
const isAsked = (page: Page) => expect(canCastle(page).first()).toBeVisible();
const isWithoutBoard = (page: Page) => expect(status(page)).toHaveText(/^No board found/);
const boards = (page: Page) => page.getByRole('button', { name: /^Board \d$/ });
const canChoose = (page: Page) => expect(boards(page)).toHaveCount(2);
const drawOwnFrame = async (page: Page) => {
  await drawFrame(page, (await boards(page).last().boundingBox())!);
  await isRead(page);
};

/** Every step, with what leads there and how one can tell. They come one after the other. */
const ways: Record<string, [(page: Page) => Promise<unknown>, (page: Page) => Promise<void>][]> = {
  'the question': [
    [(page) => button(page, 'Set up position …').click(), areThere],
    [(page) => button(page, 'Done').click(), isAsked],
  ],
  'a picture without a board': [
    [(page) => paste(page, 'first/none-1'), isWithoutBoard],
    [(page) => button(page, 'Set up position …').click(), areThere],
    [(page) => button(page, 'Done').click(), isAsked],
  ],
  'an own frame in a picture': [
    [(page) => paste(page, 'first/two-1'), canChoose],
    [drawOwnFrame, areThere],
    [(page) => button(page, 'Done').click(), isAsked],
  ],
  'a picture with a board': [[(page) => paste(page, 'first/light-1'), areThere]],
};

for (const [what, begin] of Object.entries(beginnings)) {
  test(`every step leads back to ${what}`, async ({ page, browserName }) => {
    // Many pictures, one after the other
    test.slow();
    const { board, shown, count } = await begin(page);
    await board.shows(shown);
    const address = page.url();
    const isBack = async () => {
      await expect(button(page, 'Start over')).toBeVisible();
      await board.shows(shown);
      await expect(moves(page)).toHaveCount(count);
      expect(page.url()).toBe(address);
    };
    await isBack();
    for (const [name, steps] of Object.entries(ways)) {
      await test.step(name, async () => {
        const goThere = async () => {
          for (const [go, isThere] of steps) {
            await go(page);
            await isThere(page);
          }
        };
        for (const goBack of [() => arrow(page).click(), () => pressBack(page, browserName)]) {
          await goThere();
          for (const [, isThere] of steps.slice(0, -1).reverse()) {
            await goBack();
            await isThere(page);
          }
          await goBack();
          await isBack();
        }
        await goThere();
        await tab(page, 'Analyse').click();
        await isBack();
      });
    }
  });
}
