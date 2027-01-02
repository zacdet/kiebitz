import { readFileSync } from 'node:fs';
import { expect, type Browser, type Page } from '@playwright/test';
import { inFile } from '../src/game/pgn.test-support';
import { named, pathOf } from '../src/image/screenshots.test-support';
import { best, hand, isRead, status } from './support/analysis';
import { START } from './support/board';
import {
  allGames,
  beginGame,
  foolsMate,
  games as gamesWithLots,
  mated,
  sensible,
} from './support/game';
import { solvePuzzles } from './support/home';
import { solveOwnPuzzle } from './support/own-puzzles';
import { readIn, save } from './support/progress';
import { chooseGames } from './support/read-in';
import { isCalled, tab } from './support/tabs';
import { test, type Website } from './support/website';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
const small = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 };
test.use(small);

/** Nothing takes the place of the engine here, and on GitHub it may need that long for an answer. */
const PATIENCE = { timeout: 60_000 };

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const rows = (page: Page) => page.getByRole('listitem');
const blunders = (page: Page) => page.locator('.blunders').getByRole('button');
const accuracy = (page: Page) => page.locator('tbody').getByRole('row').first();

/** Opens the app in a browser that has never seen it, and waits until it has all of it. */
async function openAnew(browser: Browser, website: Website): Promise<Page> {
  const context = await browser.newContext({
    ...small,
    baseURL: website.address,
    serviceWorkers: 'allow',
  });
  const page = await context.newPage();
  await loadAll(page);
  return page;
}

async function loadAll(page: Page): Promise<void> {
  await page.goto('./#start');
  await expect(page.getByText('Ready offline')).toBeVisible(PATIENCE);
}

/** Waits until the review knows everything, and returns how accurate both sides were. */
async function reviewed(page: Page): Promise<string> {
  await expect(blunders(page)).toHaveCount(1, PATIENCE);
  await expect(page.getByText('Still calculating')).toBeHidden(PATIENCE);
  await expect(accuracy(page)).toHaveText(/^Accuracy\s*\d+%\s*\d+%$/);
  return accuracy(page).innerText();
}

/** Goes to the page for progress, as the player does. */
async function toProgress(page: Page): Promise<void> {
  await tab(page, 'Profile').click();
  await page.getByRole('link', { name: 'Back up or read in your progress' }).click();
}

/** What is in a file with progress, whenever and in whatever order it was written. */
const allIn = (content: string) => {
  const { results, entries } = JSON.parse(content) as Record<string, { id: string }[]>;
  return [results!, entries!].map((all) => all.toSorted((a, b) => (a.id < b.id ? -1 : 1)));
};

test('without the internet, one way leads through everything, and another browser has all of it in the end', async ({
  page,
  browser,
  website,
}) => {
  test.setTimeout(300_000);
  website.cacheControl = 'no-store';
  await loadAll(page);
  const other = await openAnew(browser, website);
  await website.stop();

  await solvePuzzles(page);
  await solveOwnPuzzle(page);

  // A game that stops at a blunder. With this lot, the opponent always plays the same.
  const { lot, opponent } = gamesWithLots.find(
    ({ moves, opponent }) => moves === foolsMate && opponent === sensible,
  )!;
  const { board } = await beginGame(page, opponent, 'white', { lot, halts: true });
  board.patience = PATIENCE.timeout;
  await board.play('f2f3');
  await board.shows('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR');
  await board.play('g2g4');
  await expect(status(page)).toHaveText(/^This leads to mate/, PATIENCE);
  await expect(page.locator('.why')).toHaveText('Before, your pawn held off the mate.', PATIENCE);
  await button(page, 'Stay with my move').click();
  await board.shows(mated);

  // Its review
  await page.getByRole('link', { name: 'Review' }).click();
  const ownAccuracy = await reviewed(page);

  // A game from a file, and its review
  await tab(page, 'Play').click();
  await allGames(page).click();
  await page.getByRole('link', { name: /^Read in games/ }).click();
  const players = { White: 'InventedRook', Black: 'MadeUpPawn' };
  await chooseGames(page, inFile(players, '1. e4 e5 2. Ba6 Nxa6 3. Nf3 Nf6 0-1'));
  await rows(page).first().getByRole('button').click();
  await button(page, 'InventedRook White').click();
  await button(page, 'Open the game').click();
  const readInAccuracy = await reviewed(page);

  // A position of one's own
  await tab(page, 'Analyse').click();
  await board.shows(START);
  await button(page, 'Set up position …').click();
  await button(page, 'Clear board').click();
  for (const [side, piece, square] of [
    ['White', 'king', 'g1'],
    ['White', 'rook', 'f1'],
    ['Black', 'king', 'e8'],
    ['Black', 'queen', 'd5'],
  ] as const) {
    await page.getByRole('group', { name: side }).getByRole('button', { name: piece }).click();
    const { x, y } = await board.point(square);
    await page.mouse.click(x, y);
  }
  await board.shows('4k3/8/8/3q4/8/8/8/5RK1');
  await button(page, 'Black to move').click();
  await button(page, 'Done').click();
  await expect(status(page)).toHaveText(/^Black is winning/, PATIENCE);
  await expect(best(page)).toHaveCount(3, PATIENCE);

  // A position from a screenshot
  const screenshot = named('first/light-6');
  await hand(page, 'paste', readFileSync(pathOf(screenshot)));
  await isRead(page);
  await board.shows(screenshot.fen!);
  await button(page, 'Black to move').click();
  await button(page, 'Done').click();
  await expect(status(page)).toHaveText(/^(Black|White|Equal)/, PATIENCE);
  await expect(best(page)).toHaveCount(3, PATIENCE);

  // All of it goes into a file, and from there into a browser that has nothing yet.
  await toProgress(page);
  const { content } = await save(page);
  await toProgress(other);
  await readIn(other, content);
  await expect(status(other)).toHaveText('New results: 1 New or continued games: 2');

  // There, every game has its review, and nobody has to calculate anything.
  await tab(other, 'Play').click();
  await allGames(other).click();
  await isCalled(other, 'Your games');
  await expect(rows(other)).toHaveCount(2);
  for (const [name, numbers] of [
    ['MadeUpPawn', readInAccuracy],
    [`Opponent ${opponent}`, ownAccuracy],
  ] as const) {
    await rows(other).filter({ hasText: name }).getByRole('link').click();
    await expect(blunders(other)).toHaveCount(1);
    await expect(accuracy(other)).toHaveText(numbers, { useInnerText: true });
    await other.goBack();
  }
  await toProgress(other);
  expect(allIn((await save(other)).content)).toEqual(allIn(content));
  await other.context().close();
});
