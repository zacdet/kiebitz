import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { ScreenBoard } from '../../e2e/support/board';
import {
  afterTwo,
  bishopLost,
  byteOf,
  drawWithNextClick,
  foolsMate,
  games,
  mated,
  playGame,
  queenLost,
  stoppedGame,
} from '../../e2e/support/game';
import { readIn, save } from '../../e2e/support/progress';
import type { KeptEntry } from '../../src/game/entry';
import { manyGames } from '../../src/game/pgn.test-support';
import { toFile } from '../../src/progress/file';
import { byId } from '../../src/progress/storage.checks';
import { expect, test, type App } from './app';

/** The player loses this one as fast as possible. With its lot, the opponent always plays that. */
const { lot, moves, opponent } = games.find(({ moves }) => moves === foolsMate)!;
const [firstHalf, secondHalf] = [moves.split(' ').slice(0, 2), moves.split(' ').slice(2)];

test('the app crashes in the middle of a game, and the player goes on with it', async ({ mac }) => {
  const before = await mac.openStartPage();
  await playFirstHalf(before);
  await before.crash();

  const after = await mac.openStartPage();
  await after.click('Play');
  await after.shows(`Your game against opponent ${opponent} is not over yet`);
  const player = after.playerOf('white');
  await player.sees(afterTwo);
  await after.click('Go on with the game');
  await after.shows('It is your turn');
  await player.move(secondHalf[0]!.slice(0, 2), secondHalf[0]!.slice(2));
  await player.sees(mated);
  await after.shows(`Checkmate, opponent ${opponent} has won`);
  await after.click('Your games');
  await expect.poll(() => after.evaluate(list)).toHaveLength(1);
  await after.quit();

  const later = await mac.openStartPage();
  await later.click('Play');
  await later.shows('Play normally');
  await later.click('Your games');
  await expect.poll(() => later.evaluate(list)).toEqual([expect.stringContaining('Lost')]);
  console.log(`    ${(await later.evaluate(list))[0]}`);
});

test('a file moves games from the Mac app to the browser and back, and twice makes no difference', async ({
  mac,
  page,
  website,
}) => {
  const app = await mac.openStartPage();
  await playFirstHalf(app);
  const fromMac = join(mac.home, 'from the Mac.json');
  await saveAs(app, fromMac);

  await page.goto(`${website}#progress`);
  for (const answer of ['New or continued games: 1', 'Nothing new in this file']) {
    await readIn(page, readFileSync(fromMac, 'utf8'));
    await expect(page.getByRole('status')).toHaveText(answer);
  }
  await sameList(app, page, website, 1);

  // The game comes to its end in the browser, and there is another one.
  await page.goto(`${website}#play`);
  await click(page, 'Go on with the game');
  await expect(page.getByRole('status')).toHaveText('It is your turn');
  await page.getByRole('button', { name: 'Resign' }).click();
  await click(page, 'Yes, resign');
  await click(page, 'Another game');
  await click(page, 'Black');
  await click(page, 'Play normally');
  await expect(page.getByRole('status')).toHaveText('It is your turn');
  await page.goto(`${website}#progress`);
  const fromBrowser = join(mac.home, 'from the browser.json');
  writeFileSync(fromBrowser, (await save(page)).content);

  await app.toProgress();
  for (const answer of ['New or continued games: 2', 'Nothing new in this file']) {
    await app.pickNext(fromBrowser);
    await app.click('Read in a file');
    await app.shows(answer);
  }
  await sameList(app, page, website, 2);
});

test('a file moves halts and attempts at blunders between the Mac app and the browser, and twice makes no difference', async ({
  mac,
  page,
  website,
}) => {
  // The player has made two blunders, and first makes one of them again in the app.
  const before = join(mac.home, 'before.json');
  writeFileSync(before, toFile([], [...stoppedGame(5, bishopLost), ...stoppedGame(4, queenLost)]));
  const app = await mac.start();
  await app.toProgress();
  await app.pickNext(before);
  await app.click('Read in a file');
  await app.shows('New or continued games: 2');
  await app.click('Freibauer');
  await app.click('Practise');
  await app.shows('Due: 2');
  await app.click('Repeat');
  await app.shows('From your game against opponent 3, 5 days ago');
  const player = app.playerOf('white');
  await player.sees(bishopLost.pieces);
  await player.move('f1', 'a6');
  await app.shows('Not solved');
  await app.quit();

  const later = await mac.openStartPage();
  await later.click('Practise');
  await later.shows('Due: 1');
  const fromMac = join(mac.home, 'from the Mac.json');
  await saveAs(later, fromMac);
  await page.goto(`${website}#progress`);
  for (const answer of ['New or continued games: 2', 'Nothing new in this file']) {
    await readIn(page, readFileSync(fromMac, 'utf8'));
    await expect(page.getByRole('status')).toHaveText(answer);
  }

  // Then comes the other one, in the browser.
  await page.goto(`${website}#practice`);
  await expect(page.getByText('Due: 1')).toBeVisible();
  await page.getByRole('link', { name: 'Repeat' }).click();
  await expect(page.getByText('From your game against opponent 3, 4 days ago')).toBeVisible();
  const board = new ScreenBoard(page);
  await board.shows(queenLost.pieces);
  await board.play('h5e5');
  await expect(page.getByRole('status')).toHaveText('Not solved');
  await page.goto(`${website}#progress`);
  const fromBrowser = join(mac.home, 'from the browser.json');
  writeFileSync(fromBrowser, (await save(page)).content);
  await later.toProgress();
  for (const answer of ['New or continued games: 1', 'Nothing new in this file']) {
    await later.pickNext(fromBrowser);
    await later.click('Read in a file');
    await later.shows(answer);
  }
  await later.click('Freibauer');
  await later.click('Practise');
  await later.shows('Mistakes from rounds and games come again after three days.');

  const back = join(mac.home, 'back again.json');
  await saveAs(later, back);
  const entries = entriesIn(back);
  expect(entries).toEqual(entriesIn(fromBrowser));
  const kinds = Object.groupBy(entries, ({ kind }) => kind);
  expect([kinds.halt?.length, kinds.attempt?.length]).toEqual([2, 2]);
  console.log(`    In both of them: ${entries.length} entries, with 2 halts and 2 attempts`);
});

test('a file with 1,000 games shows them, and one of them gets its review', async ({ mac }) => {
  const file = join(mac.home, 'games.pgn');
  writeFileSync(file, manyGames(1000));
  const app = await mac.openStartPage();
  await app.click('Play');
  await app.click('Read in games');
  await app.pickNext(file);
  const begin = performance.now();
  await app.click('Choose a file');
  await app.shows('Games in this file: 1000');
  await app.shows('InventedRook – Made up № 1');
  const seconds = ((performance.now() - begin) / 1000).toFixed(1);
  await app.click('InventedRook – Made up № 2');
  await app.click('InventedRook White');
  await app.click('Open the game');
  // The review is there, and the engine has begun with it.
  await app.shows('Checkmate, you have won');
  await app.shows('Accuracy');
  // From there, the link at the top leads back to the others in the file.
  await app.click('Read in games');
  await app.shows('Games in this file: 1000');
  await app.click('Play');
  await app.click('Your games');
  await expect.poll(() => app.evaluate(list)).toEqual([expect.stringMatching(/^Made up № 2 Won/)]);
  await app.quit();

  // Only that one has stayed.
  const later = await mac.openStartPage();
  await later.click('Play');
  await later.click('Your games');
  await expect.poll(() => later.evaluate(list)).toHaveLength(1);
  console.log(`    The list of the file is there after ${seconds} s`);
  console.log(`    In the app: ${(await later.evaluate(list))[0]}`);
});

async function saveAs(app: App, file: string): Promise<void> {
  await app.toProgress();
  await app.pickNext(file);
  await app.click('Save as a file');
  await expect.poll(() => existsSync(file)).toBe(true);
}

const entriesIn = (file: string): KeptEntry[] =>
  JSON.parse(readFileSync(file, 'utf8')).entries.sort(byId);

/** Begins a game on the start page. After two moves, it is the turn of the player again. */
async function playFirstHalf(app: App): Promise<void> {
  await app.click('Play');
  await app.click(`Opponent ${opponent}`);
  await app.evaluate(drawWithNextClick, byteOf(lot));
  await app.click('Play normally');
  // Before that, the board does not take any moves.
  await app.shows('Resign');
  await playGame(app.playerOf('white'), 'white', firstHalf.join(' '));
}

const click = (page: Page, name: string) => page.getByRole('button', { name }).click();

/** Checks that so many games are in the list of both of them, and that it is the same list. */
async function sameList(app: App, page: Page, website: string, count: number): Promise<void> {
  await app.click('Freibauer');
  await app.click('Play');
  await app.click('Your games');
  await page.goto(`${website}#games`);
  await expect.poll(() => page.evaluate(list)).toHaveLength(count);
  const inBrowser = await page.evaluate(list);
  await expect.poll(() => app.evaluate(list)).toEqual(inBrowser);
  console.log(`    In both of them: ${inBrowser.join(' | ')}`);
  await app.click('Play');
}

/** Runs in the page: every line of the list. Every browser joins a date and a time in its own way. */
const list = () =>
  [...document.querySelectorAll<HTMLElement>('[role=listitem]')].map((one) =>
    one.innerText.replace(/\s+/g, ' ').replace(' at ', ', '),
  );
