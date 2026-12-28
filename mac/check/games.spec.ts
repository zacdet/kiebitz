import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import {
  afterTwo,
  byteOf,
  drawWithNextClick,
  games,
  mated,
  playGame,
} from '../../e2e/support/game';
import { readIn, save } from '../../e2e/support/progress';
import { expect, test, type App } from './app';

/** The player loses this one as fast as possible. With its lot, the opponent always plays that. */
const { lot, moves, opponent } = games.find(({ player }) => player === 'white')!;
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
  await later.shows('Begin the game');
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
  await toProgress(app);
  await app.pickNext(fromMac);
  await app.click('Save as a file');
  await expect.poll(() => existsSync(fromMac)).toBe(true);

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
  await click(page, 'Begin the game');
  await expect(page.getByRole('status')).toHaveText('It is your turn');
  await page.goto(`${website}#progress`);
  const fromBrowser = join(mac.home, 'from the browser.json');
  writeFileSync(fromBrowser, (await save(page)).content);

  await toProgress(app);
  for (const answer of ['New or continued games: 2', 'Nothing new in this file']) {
    await app.pickNext(fromBrowser);
    await app.click('Read in a file');
    await app.shows(answer);
  }
  await sameList(app, page, website, 2);
});

/** Begins a game on the start page. After two moves, it is the turn of the player again. */
async function playFirstHalf(app: App): Promise<void> {
  await app.click('Play');
  await app.click(`Opponent ${opponent}`);
  await app.evaluate(drawWithNextClick, byteOf(lot));
  await app.click('Begin the game');
  // Before that, the board does not take any moves.
  await app.shows('Resign');
  await playGame(app.playerOf('white'), 'white', firstHalf.join(' '));
}

async function toProgress(app: App): Promise<void> {
  await app.click('Freibauer');
  await app.click('Profile');
  await app.click('In total: ');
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

/** Runs in the page: every line of the list. Browsers do not agree on which spaces a time has. */
const list = () =>
  [...document.querySelectorAll('li')].map((one) => one.innerText.replace(/\s+/g, ' '));
