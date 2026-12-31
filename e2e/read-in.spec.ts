import { appendFileSync, utimesSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import type { Beginning } from '../src/game/entry';
import { fromChessCom, fromLichess, inFile, manyGames } from '../src/game/pgn.test-support';
import { toFile } from '../src/progress/file';
import { play as playLine } from '../src/why/play.test-support';
import { ScreenBoard } from './support/board';
import { replaceEngine } from './support/engine';
import { allGames, bishopLost, countedGames, goodMoves } from './support/game';
import { areDue } from './support/mistakes';
import { failToRead, keepStorageBusy, readIn, save } from './support/progress';
import { chooseGames } from './support/read-in';
import { skipRest } from './support/review';
import { arrow, isCalled, tab } from './support/tabs';
import { enlargeLetters, goOnTo, lineOf } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });
const games = (page: Page) => page.getByRole('listitem');

/** Runs in the page: for how long nothing else could happen at most, in milliseconds. */
function watchPauses() {
  let last = performance.now();
  const seen = { longest: 0 };
  setInterval(() => {
    const now = performance.now();
    seen.longest = Math.max(seen.longest, now - last);
    last = now;
  });
  return seen;
}

/** Runs in the page: from now on, whoever reads something from a file waits until it is released. */
function holdFiles() {
  const { text } = Blob.prototype;
  let release = () => {};
  const released = new Promise<void>((goOn) => (release = goOn));
  const held = { waiting: 0, release: () => release() };
  Blob.prototype.text = async function () {
    held.waiting++;
    await released;
    return text.call(this);
  };
  return held;
}

/**
 * Opens a game from the list for somebody who was White in it, and goes back there. The game has to
 * be where it was, and whoever has no mouse goes on from there.
 */
async function openAndComeBack(page: Page, number: number, inBetween = async () => {}) {
  const line = lineOf(page, number);
  await line.getByRole('button').click();
  await line.getByRole('button', { name: 'InventedRook White' }).click();
  const open = line.getByRole('button', { name: 'Open the game' });
  await open.scrollIntoViewIfNeeded();
  const top = (await line.boundingBox())!.y;
  await open.click();
  await expect(status(page)).toHaveText('Checkmate, you have won');
  await inBetween();
  await page.getByRole('link', { name: 'Read in games' }).click();
  await expect(line.getByRole('button')).toBeFocused();
  expect(Math.abs((await line.boundingBox())!.y - top)).toBeLessThan(2);
}

test('a file with 1,000 games shows all of them, and meanwhile the page never stands still', async ({
  page,
}) => {
  // Here, no name needs a second line. So the list is as long as it takes the others to be.
  await page.setViewportSize({ width: 540, height: 640 });
  await replaceEngine(page);
  await page.goto('./#play');
  await page.getByRole('link', { name: 'Read in games' }).click();
  await expect(button(page, 'Choose a file')).toBeVisible();
  const pauses = await page.evaluateHandle(watchPauses);
  await chooseGames(page, manyGames(1000));
  await expect(status(page)).toHaveText('Games in this file: 1000');
  await expect(games(page).first()).toContainText('InventedRook – Made up № 1');
  // Whoever wants to can open one of them at once. The second click of a double click does nothing,
  // also when the question is there by then.
  await games(page).nth(2).getByRole('button').dblclick({ delay: 100 });
  const question = page.getByRole('group', { name: 'Which side were you?' });
  await expect(question).toBeVisible();
  // From the start, the list is as long as the file, so this leads to the oldest game.
  await page.keyboard.press('End');
  await expect(lineOf(page, 1000)).toBeInViewport();
  await expect(lineOf(page, 1000)).toContainText('InventedRook – Made up № 1000');
  // Of a long page, WebKit keeps much more drawn than of anything that scrolls within the window.
  expect(await page.evaluate(() => scrollY)).toBe(0);

  // Now somebody goes past half of them, faster than the app can read them.
  await page.evaluate(async () => {
    const { body } = document;
    const middle = body.scrollHeight / 2;
    for (let top = 0; top < middle; top += 2 * innerHeight) {
      body.scrollTo(0, top);
      await new Promise(requestAnimationFrame);
    }
    body.scrollTo(0, middle);
  });
  // It reads them in turn. So by then, it is through with all of those above.
  const line = lineOf(page, 500);
  await expect(line).toContainText('Made up № 500');
  // What it has left out on the way comes as soon as somebody goes back there.
  const goTo = (share: number) =>
    page.evaluate((share) => document.body.scrollTo(0, document.body.scrollHeight * share), share);
  await goTo(1 / 4);
  await expect(lineOf(page, 250)).toContainText('Made up № 250');
  // But what it is still reading when somebody goes on does not come any more.
  const files = await page.evaluateHandle(holdFiles);
  await goTo(5 / 8);
  await expect.poll(() => files.evaluate(({ waiting }) => waiting)).toBe(1);
  await goTo(7 / 8);
  await files.evaluate(({ release }) => release());
  await expect(lineOf(page, 875)).toContainText('Made up № 875');
  await expect(lineOf(page, 625)).not.toBeAttached();
  await goTo(1 / 2);
  await expect(line).toContainText('Made up № 500');
  // All of them at once would take too much memory. But nobody takes the question away.
  await expect.poll(() => games(page).count()).toBeLessThan(100);
  await expect(question).toBeVisible();
  // On GitHub, these are up to 0.3 seconds.
  expect(await pauses.evaluate(({ longest }) => longest)).toBeLessThan(1000);

  // Whoever comes back from one of them goes on with the next one. To analyse it in between changes
  // nothing about that.
  await openAndComeBack(page, 500, async () => {
    await page.getByRole('main').getByRole('link', { name: 'Analyse' }).click();
    await page.getByRole('link', { name: 'Review' }).click();
  });
  // The game is where it was, although the question further up is no longer there.
  await expect(question).toBeHidden();
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('it is the window that scrolls, down to the oldest game and back to where somebody was, also with large letters', async ({
    page,
  }) => {
    await replaceEngine(page);
    await page.goto('./#read-in');
    await enlargeLetters(page);
    await chooseGames(page, manyGames(100));
    await goOnTo(page, 100);
    await expect(lineOf(page, 100)).toBeInViewport();
    const down = await page.evaluate(() => scrollY);
    expect(down).toBeGreaterThan(0);
    await page.evaluate((top) => scrollTo(0, top), down / 2);
    await openAndComeBack(page, 50);
  });
});

test('a game from a file gets its review, and its blunder comes again after three days', async ({
  page,
}) => {
  // Every engine finds the same in this game.
  const { better, reply } = bishopLost;
  const found = {
    'e2e4 e7e5': { cp: 37, moves: better },
    'e2e4 e7e5 f1a6': { cp: 601, moves: reply },
  };
  await page.clock.install();
  await replaceEngine(page, goodMoves(['e2e4 e7e5 f1a6 b8a6 g1f3 g8f6'], found));
  await page.goto('./#read-in');
  const players = { White: 'InventedRook', Black: 'MadeUpPawn' };
  const file = [
    inFile(players, '1. e4 e5 2. Ba6 Nxa6 3. Nf3 Nf6 0-1'),
    inFile(players, '1. e4 e5 2. Ke3 1-0'),
    inFile({ White: 'NobodysBishop', Black: 'InventedRook' }, '1. d4 d5 1/2-1/2'),
  ].join('');
  await chooseGames(page, file);

  await games(page).first().getByRole('button').click();
  const open = button(page, 'Open the game');
  await expect(open).toBeDisabled();
  await button(page, 'InventedRook White').click();
  const storage = await page.evaluateHandle(keepStorageBusy);
  await open.click();
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await storage.evaluate(({ release }) => release());
  await skipRest(page);
  await expect(status(page)).toHaveText('You have lost');
  const blunder = page.locator('.blunders').getByRole('button');
  await expect(blunder).toHaveCount(1);
  await expect(blunder).toContainText('This costs material');

  // The arrow at the top leads back to the others. One of them goes wrong, but the last one does not.
  // By now, the app knows the player.
  await expect(arrow(page)).toHaveAccessibleName('Back to Read in games');
  // That stays so when somebody has a look at another page meanwhile and comes back.
  for (const name of ['Play', 'Practise'] as const) {
    await tab(page, name).click();
    await isCalled(page, name);
    await page.goBack();
    await expect(arrow(page)).toHaveAccessibleName('Back to Read in games');
  }
  await arrow(page).click();
  await expect(games(page)).toHaveCount(3);
  const damaged = games(page).nth(1).getByRole('button');
  await damaged.click();
  await expect(page.getByRole('alert')).toHaveText('Move 2 is against the rules');
  await expect(open).toBeHidden();
  await damaged.click();
  await expect(page.getByRole('alert')).toBeHidden();
  await games(page).last().getByRole('button').click();
  await expect(button(page, 'InventedRook Black')).toHaveAttribute('aria-pressed', 'true');
  // Whoever chooses a file again before the storage answers has gone on, and nobody takes them away.
  const hanging = await page.evaluateHandle(keepStorageBusy);
  await open.click();
  await chooseGames(page, file);
  await hanging.evaluate(({ release }) => release());
  await games(page).last().getByRole('button').click();
  await open.click();
  await expect(status(page)).toHaveText('Draw');

  // However often somebody reads in a game, there is only one of it.
  await page.reload();
  await page.goto('./#read-in');
  await chooseGames(page, file);
  await games(page).last().getByRole('button').click();
  await open.click();
  await expect(status(page)).toHaveText('Draw');
  // One level after the other, the arrow leads to the page from which one gets to all games.
  for (const name of ['Back to Read in games', 'Back to Play']) {
    await expect(arrow(page)).toHaveAccessibleName(name);
    await arrow(page).click();
  }
  await allGames(page).click();
  await expect(page.getByRole('heading', { name: 'Your games', level: 1 })).toBeVisible();
  await expect(games(page)).toHaveCount(2);
  await expect(games(page).first()).toContainText('NobodysBishop');
  await expect(games(page).last()).toContainText('MadeUpPawn');
  // So it is among those that the player has opened with, too.
  await page.goto('./#profile/white/King%27s%20Pawn%20Game');
  await expect(games(page)).toHaveCount(1);
  await expect(games(page)).toContainText('MadeUpPawn');

  await page.goto('./#practice');
  await areDue(page, 0);
  await page.goto('./#start');
  await page.clock.fastForward(3 * DAY);
  await page.goto('./#practice');
  await areDue(page, 1);
  await page.getByRole('link', { name: 'Your mistakes' }).click();
  await expect(page.getByText('From your game against MadeUpPawn')).toBeVisible();
  const { position } = playLine(INITIAL_FEN, 'e2e4 e7e5').last();
  await new ScreenBoard(page).shows(makeBoardFen(position.board));
});

test('a game from a file remembers how strong the player was when they opened it', async ({
  page,
}) => {
  await page.goto('./#progress');
  await readIn(page, toFile([], countedGames(Date.now() - DAY, [6, true], [6, true], [6, true])));
  await expect(status(page)).toHaveText('New or continued games: 3');
  // The app cannot look at their games at first, so it does that once more before it keeps this one.
  await page.evaluate(failToRead, { which: 'beginning', times: 1 });
  await page.goto('./#read-in');
  await chooseGames(page, inFile({ White: 'InventedRook' }, '1. e4 e5 1/2-1/2'));
  await games(page).getByRole('button').click();
  await button(page, 'InventedRook White').click();
  await button(page, 'Open the game').click();
  await expect(status(page)).toHaveText('Draw');
  await page.goto('./#progress');
  const { entries } = JSON.parse((await save(page)).content);
  const beginning = entries.find(({ source }: Partial<Beginning>) => source);
  // As in `elo.spec.ts` after the same games
  expect(beginning).toMatchObject({ player: 'white', strength: 2089 });
});

test('if a file has no games, or nobody can read it any more, the player hears so', async ({
  page,
}) => {
  await page.goto('./#read-in');
  const help = page.getByText('Choose a file with games from Lichess or Chess.com.');
  await chooseGames(page, 'Nothing but a letter');
  await expect(status(page)).toHaveText('There is no game in this file');
  await expect(help).toBeVisible();

  const path = test.info().outputPath('games.pgn');
  writeFileSync(path, `${fromLichess}\n\n${fromChessCom}`);
  // WebKit takes a file for the same as long as its time is within the same second.
  const longAgo = new Date('2026-11-12');
  utimesSync(path, longAgo, longAgo);
  await chooseGames(page, { path });
  await expect(status(page)).toHaveText('Games in this file: 2');
  await expect(help).toBeHidden();
  // Somebody changes it meanwhile.
  appendFileSync(path, '\n');
  await games(page).first().getByRole('button').click();
  await expect(status(page)).toHaveText('The file could not be read');
  await expect(lineOf(page, 1)).toBeHidden();
  await expect(help).toBeVisible();

  // This may happen far down in the list, where the next one does not begin.
  writeFileSync(path, manyGames(200));
  utimesSync(path, longAgo, longAgo);
  await chooseGames(page, { path });
  await expect(lineOf(page, 1)).toBeInViewport();
  appendFileSync(path, '\n');
  await page.keyboard.press('End');
  await expect(status(page)).toHaveText('The file could not be read');
  await chooseGames(page, manyGames(200));
  await expect(lineOf(page, 1)).toBeInViewport();
});
