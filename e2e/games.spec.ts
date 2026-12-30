import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import de from '../src/i18n/de/game';
import { playedAt } from '../src/home/played.test-support';
import { toFile } from '../src/progress/file';
import { ScreenBoard, START } from './support/board';
import { replaceEngine } from './support/engine';
import {
  afterTwo,
  allGames,
  beginGame,
  findingsFor,
  foolsMate,
  inGame,
  longGames,
  mated,
  sensible,
  sitDown,
} from './support/game';
import { threeRounds } from './support/home';
import { looksRight } from './support/look';
import {
  blockStorage,
  fillStorage,
  forget,
  keep,
  keepStorageBusy,
  readIn,
  save,
} from './support/progress';
import { arrow } from './support/tabs';
import {
  enlargeLetters,
  everythingFits,
  goOnTo,
  largeLettersFit,
  lineOf,
  tabKey,
} from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });
/** The games on their page, the latest first. */
const games = (page: Page) => page.getByRole('listitem');

/** Runs in the page: how many lines of the list are there at once at most. */
function countLines() {
  const most = { lines: 0 };
  new MutationObserver(() => {
    const { length } = document.querySelectorAll('[role=listitem]');
    most.lines = Math.max(most.lines, length);
  }).observe(document.body, { childList: true, subtree: true });
  return most;
}

/** Starts the app again. The list only comes when everything is written. */
async function restart(page: Page): Promise<void> {
  await page.goto('./#games');
  await expect(games(page).first()).toBeVisible();
  await page.goto('./#play');
  await page.reload();
}

/** What the opponent finds in the game that White loses as fast as possible. */
const [reply, mate] = findingsFor(foolsMate, 'black');

test('in the middle of a game the app starts again, and the player goes on to the end', async ({
  page,
}) => {
  await replaceEngine(page, reply);
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  await replaceEngine(page, mate);
  await page.reload();
  await board.shows(afterTwo);
  await expect(status(page)).toHaveText(`Your game against opponent ${sensible} is not over yet`);
  // Until the player goes on, the board takes no moves.
  await board.play('g2g4');
  await board.shows(afterTwo);
  await button(page, 'Go on with the game').click();
  await expect(status(page)).toHaveText('It is your turn');
  await board.play('g2g4');
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);

  expect(page.workers()).toHaveLength(1);
  await arrow(page).click();
  await expect(games(page)).toHaveCount(1);
  // Many games take a lot of memory, and the engine as well. In the list, nobody needs it.
  await expect.poll(() => page.workers()).toEqual([]);
  const year = `${new Date().getFullYear()}`;
  for (const part of [`Opponent ${sensible}`, 'Lost', 'White', year]) {
    await expect(games(page)).toContainText(part);
  }
  await games(page).getByRole('link').click();
  await board.shows(START);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await button(page, 'Forward').click();
  await button(page, 'Forward').click();
  await board.shows(afterTwo);
  await button(page, 'To the end').click();
  await board.shows(mated);
  await expect(button(page, 'Forward')).toBeDisabled();
  // It is only there to look at.
  await board.play('a2a3');
  await board.shows(mated);
  await page.getByRole('main').getByRole('link', { name: 'Analyse' }).click();
  await board.shows(mated);

  // A game that is over does not wait for anybody.
  await restart(page);
  await expect(button(page, 'Play normally')).toBeVisible();
});

test('whoever wants another game is asked first, and the one before stays in the list', async ({
  page,
}) => {
  await replaceEngine(page, reply);
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  await page.reload();
  const ask = async () => {
    await button(page, 'New game').click();
    await expect(status(page)).toHaveText(
      'Do you want to abandon this game and begin another one?',
    );
  };
  await ask();
  await button(page, 'No, keep it').click();
  await expect(button(page, 'Go on with the game')).toBeVisible();
  await ask();
  await button(page, 'Yes, abandon it').click();
  await button(page, `Opponent ${sensible}`).click();
  await button(page, 'Black').click();
  await replaceEngine(page, ...findingsFor(foolsMate, 'white'));
  await button(page, 'Play normally').click();
  await sitDown(page, 'black').play(foolsMate);
  await expect(status(page)).toHaveText('Checkmate, you have won');

  await restart(page);
  // None of them waits.
  await expect(button(page, 'Play normally')).toBeVisible();
  await allGames(page).click();
  await expect(games(page)).toHaveCount(2);
  await expect(games(page).first()).toContainText('Won');
  await expect(games(page).last()).toContainText('Abandoned');
  await games(page).last().getByRole('link').click();
  await expect(status(page)).toHaveText('The game was abandoned');
  await button(page, 'To the end').click();
  await board.shows(afterTwo);
  await arrow(page).click();
  await expect(games(page)).toHaveCount(2);
  // An address can also lead from one game to another.
  const latest = await games(page).first().getByRole('link').getAttribute('href');
  await games(page).last().getByRole('link').click();
  await expect(status(page)).toHaveText('The game was abandoned');
  await page.goto(`./${latest}`);
  await expect(status(page)).toHaveText('Checkmate, you have won');
  await arrow(page).click();
  await expect(games(page)).toHaveCount(2);
  await arrow(page).click();
  await expect(button(page, 'Play normally')).toBeVisible();
});

for (const count of [0, 1, 5, 6]) {
  test(`before a game, the latest five of ${count} are there, and the way to all of them`, async ({
    page,
  }) => {
    const entries = longGames(count);
    if (count > 0) await keep(page, [], entries);
    await page.goto('./#play');
    const box = page.getByRole('list').last();
    await expect(box.getByRole('listitem')).toHaveText([
      // The entries of a game stand together, and the games begin with the oldest one.
      ...Array.from({ length: Math.min(count, 5) }, () => /^Opponent 1 .*2026.* White Lost\s*$/),
      `All games ${count}`,
      'Read in games …',
    ]);
    const links = box.getByRole('link');
    const ids = [...new Set(entries.map(({ game }) => game))].reverse().slice(0, 5);
    expect(await links.evaluateAll((all) => all.map((one) => one.getAttribute('href')))).toEqual([
      ...ids.map((id) => `#games/${id}`),
      '#games',
      '#read-in',
    ]);
    await allGames(page).click();
    await expect(page.getByRole('heading', { name: 'Your games', level: 1 })).toBeVisible();
    await expect(games(page)).toHaveCount(count);
  });
}

test('whoever comes back to a window finds what has happened to the game in the other one', async ({
  context,
  page,
}) => {
  await replaceEngine(page, reply);
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');

  const other = await context.newPage();
  await replaceEngine(other, mate);
  await other.goto('./#play');
  await button(other, 'Go on with the game').click();
  await new ScreenBoard(other).play('g2g4');
  await expect(status(other)).toHaveText(`Checkmate, opponent ${sensible} has won`);

  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await board.shows(mated);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await arrow(page).click();
  await expect(games(page)).toHaveCount(1);

  // The list looks for more as well.
  await button(other, 'Another game').click();
  await button(other, 'Play normally').click();
  await expect(button(other, 'Resign')).toBeVisible();
  await expect(async () => {
    await page.evaluate(() => dispatchEvent(new Event('focus')));
    await expect(games(page)).toHaveCount(2, { timeout: 100 });
  }).toPass();
  await expect(games(page).first()).toContainText('Not over yet');
  await games(page).first().getByRole('link').click();
  await expect(status(page)).toHaveText('Not over yet');
  // The engine would say what to play.
  await expect(page.getByRole('main').getByRole('link', { name: 'Analyse' })).toBeHidden();
});

test('games from a file wait as well, one after the other, before another one can begin', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('./#play');
  await button(page, 'Play normally').click();
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await page.goto('./#progress');
  await readIn(
    page,
    toFile(
      [],
      longGames(2).filter(({ kind }) => kind !== 'end'),
    ),
  );
  await expect(status(page)).toHaveText('New or continued games: 2');

  await page.goto('./#play');
  await expect(status(page)).toHaveText('You have resigned');
  // It takes a while until the storage answers. The page would wait for a second, but its clock
  // stands still.
  const storage = await page.evaluateHandle(keepStorageBusy);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await button(page, 'Another game').click();
  await button(page, 'Play normally').click();
  await storage.evaluate(({ release }) => release());
  for (let i = 0; i < 2; i++) {
    await expect(status(page)).toHaveText('Your game against opponent 1 is not over yet');
    await button(page, 'New game').click();
    await button(page, 'Yes, abandon it').click();
  }
  await button(page, 'Play normally').click();
  await expect(status(page)).toHaveText('It is your turn');
});

test('while there is no room for a game, the player knows, and nothing is missing later', async ({
  page,
}) => {
  await page.goto('./#play');
  await replaceEngine(page, reply, mate);
  const storage = await page.evaluateHandle(fillStorage);
  await button(page, `Opponent ${sensible}`).click();
  await button(page, 'Play normally').click();
  const warning = page.getByRole('alert');
  await expect(warning).toHaveText('Not saved');
  const { play } = sitDown(page, 'white');
  await play('f2f3 e7e5');
  await arrow(page).click();
  await expect(warning).toHaveText('Not saved');
  await expect(games(page)).toContainText('Not over yet');
  await page.goto('./#start');
  await expect(warning).toHaveText('Not saved');
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(warning).toBeHidden();

  // After a look at the list, the engine starts anew as soon as the game is there again.
  await replaceEngine(page, mate);
  await page.goto('./#play');
  await new ScreenBoard(page).play('g2g4');
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await restart(page);
  await allGames(page).click();
  await expect(games(page)).toHaveCount(1);
  await games(page).getByRole('link').click();
  await button(page, 'To the end').click();
  await new ScreenBoard(page).shows(mated);
});

test('if there is no room to abandon a game either, the player knows', async ({ page }) => {
  await page.goto('./#play');
  await button(page, 'Play normally').click();
  await restart(page);
  await button(page, 'New game').click();
  const storage = await page.evaluateHandle(fillStorage);
  await button(page, 'Yes, abandon it').click();
  await expect(button(page, 'Play normally')).toBeVisible();
  const warning = page.getByRole('alert');
  await expect(warning).toHaveText('Not saved');
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(warning).toBeHidden();
});

test('if there is no room for the games in a file, the player knows, and can try again', async ({
  page,
}) => {
  await page.goto('./#progress');
  const file = toFile([], longGames(2));
  const storage = await page.evaluateHandle(fillStorage);
  await readIn(page, file);
  await expect(status(page)).toHaveText('That did not work. Please try again.');
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await readIn(page, file);
  await expect(status(page)).toHaveText('New or continued games: 2');
});

test('as long as the storage does not answer, the player knows that nothing is kept', async ({
  page,
}) => {
  await replaceEngine(page, reply);
  const { board } = await beginGame(page, 1, 'white');
  const storage = await page.evaluateHandle(keepStorageBusy);
  await board.play('f2f3');
  const warning = page.getByRole('alert');
  await expect(warning).toHaveText('Not saved');
  await storage.evaluate(({ release }) => release());
  await expect(warning).toBeHidden();
});

test('where nothing can be kept, the player can still play', async ({ page }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.addInitScript(blockStorage);
  await replaceEngine(page, reply, mate);
  const { play } = await beginGame(page, sensible, 'white');
  await play(foolsMate);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await arrow(page).click();
  await expect(games(page)).toContainText('Lost');
  const alerts = page.getByRole('alert');
  await expect(alerts).toHaveText(['Not saved', 'Your games could not be loaded']);
  // After a restart, nobody can say whether there have been any.
  await page.reload();
  await expect(alerts).toHaveText(['Your games could not be loaded']);
  await expect(page.getByText('You have not played a game yet')).toBeHidden();
  await page.goto('./#games/any');
  await expect(alerts).toHaveText(['The board could not be loaded']);
  await looksRight(page);
  expect(errors).toEqual([]);
});

test('a file brings the games to another browser, and twice makes no difference', async ({
  page,
}) => {
  await replaceEngine(page, reply, mate);
  const { board, play } = await beginGame(page, sensible, 'white');
  await play(foolsMate);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await page.goto('./#games');
  await expect(games(page)).toHaveCount(1);
  const before = await games(page).allInnerTexts();

  await page.goto('./#progress');
  const { content } = await save(page);
  expect(JSON.parse(content)).toMatchObject({ version: 2, results: [] });
  await forget(page);
  await page.goto('./#games');
  await page.reload();
  await expect(page.getByText('You have not played a game yet')).toBeVisible();

  await page.goto('./#progress');
  await readIn(page, content);
  await expect(status(page)).toHaveText('New or continued games: 1');
  await readIn(page, content);
  await expect(status(page)).toHaveText('Nothing new in this file');
  const round = playedAt(Date.now(), { kind: 'mixed', round: 'mixed' }, { tactics: [1, 1] });
  const more = longGames(2);
  const storage = await page.evaluateHandle(keepStorageBusy);
  await readIn(page, toFile(round, more));
  await expect(status(page)).toHaveText('The file is being read in');
  await storage.evaluate(({ release }) => release());
  await expect(status(page)).toHaveText('New results: 1 New or continued games: 2');
  await page.goto('./#games');
  await expect(games(page)).toHaveCount(3);
  expect((await games(page).allInnerTexts())[0]).toEqual(before[0]);
  await games(page).first().getByRole('link').click();
  await button(page, 'To the end').click();
  await board.shows(mated);
});

test('whoever saves while a file is being read in gets all of it as well', async ({ page }) => {
  // With this page comes the storage for games.
  await page.goto('./#games');
  await expect(page.getByText('You have not played a game yet')).toBeVisible();
  await page.goto('./#progress');
  const storage = await page.evaluateHandle(keepStorageBusy);
  // So many that they do not come in all at once
  const entries = longGames(15);
  await readIn(page, toFile([], entries));
  await expect(status(page)).toHaveText('The file is being read in');
  const download = page.waitForEvent('download');
  await button(page, 'Save as a file').click();
  await expect(status(page)).toHaveText('The file is being read in');
  await storage.evaluate(({ release }) => release());
  const saved = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
  expect(saved.entries).toHaveLength(entries.length);
  await expect(status(page)).toHaveText('New or continued games: 15');
});

test('an address without a game says so, and leads back to the others', async ({ page }) => {
  await page.goto('./#games/nobody');
  await expect(page.getByText('This game is not here')).toBeVisible();
  await looksRight(page);
  await arrow(page).click();
  await expect(page.getByText('You have not played a game yet')).toBeVisible();
});

test('500 games hardly delay the start page, and their list goes on to the last one', async ({
  page,
}) => {
  // It is loaded many times, and it takes a while until all of them are there.
  test.slow();
  await page.addInitScript(() => {
    // When there is something to see, in milliseconds since the page was asked for
    const observer = new MutationObserver(() => {
      if (!document.querySelector('#why')) return;
      observer.disconnect();
      requestAnimationFrame(() => Object.assign(window, { seen: performance.now() }));
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  const seen = async () => {
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      await page.goto('./#start');
      await page.reload();
      await page.waitForFunction(() => 'seen' in window);
      times.push(await page.evaluate(() => (window as unknown as { seen: number }).seen));
    }
    return times.toSorted((a, b) => a - b)[2]!;
  };
  // Since the last game there were four rounds, so it is no game that is next. Then the start page
  // looks for all games first, and for the blunders in them after that.
  await keep(page, [
    ...threeRounds(),
    ...playedAt(Date.now(), { kind: 'mixed', round: 'another' }, { tactics: [1, 1] }),
  ]);
  const without = await seen();
  await page.goto('./#progress');
  const file = toFile([], longGames(500, { haveStopped: true }));
  await readIn(page, file);
  await expect(status(page)).toHaveText('New or continued games: 500', { timeout: 30_000 });
  const withThem = await seen();
  await page.goto('./#games');
  // All of them at once would take too much memory. So only the lines near the window are there.
  await expect(games(page).first()).toBeVisible();
  expect(await games(page).count()).toBeLessThan(50);
  await expect(games(page).first()).toHaveAttribute('aria-setsize', '500');
  await goOnTo(page, 500);
  await expect.poll(() => games(page).count()).toBeLessThan(100);
  await expect(games(page).last()).toHaveAttribute('aria-posinset', '500');
  await expect(games(page).last()).toContainText('Jan 1, 2026');
  // Where the tabs are at the bottom, all of it is above them.
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(async () => {
    await page.keyboard.press('End');
    const [last, tabs] = await Promise.all(
      [lineOf(page, 500), page.getByRole('navigation')].map((one) => one.boundingBox()),
    );
    expect(tabs!.width).toBe(360);
    expect(last!.y).toBeGreaterThan(0);
    expect(last!.y + last!.height).toBeLessThanOrEqual(tabs!.y);
  }).toPass({ intervals: [50], timeout: 15_000 });
  await games(page).last().getByRole('link').click();
  await expect(status(page)).toHaveText('You have resigned');
  const [before, after, megabytes] = [without, withThem, file.length / 1e6];
  console.log(
    `    Start page after ${before.toFixed(0)} ms, with 500 games after ${after.toFixed(0)} ms. ` +
      `They take ${megabytes.toFixed(2)} MB in a file.`,
  );
  expect(after - before).toBeLessThan(300);
});

test('whoever goes through the list by keyboard gets to the last game, also with large letters', async ({
  browserName,
  page,
}) => {
  await keep(page, [], longGames(50));
  await page.goto('./#games');
  await enlargeLetters(page);
  await expect(games(page).last()).not.toBeInViewport();
  await lineOf(page, 1).getByRole('link').focus();
  for (let number = 2; number <= 50; number++) {
    // On a busy machine, it takes a moment until there are more.
    await expect(lineOf(page, number)).toBeAttached();
    await page.keyboard.press(tabKey(browserName));
    await expect(lineOf(page, number).getByRole('link')).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText('You have resigned');
  // Every page begins at its top, wherever somebody was when they left it.
  await allGames(page).click();
  await expect(lineOf(page, 1)).toBeInViewport();
});

test('whoever goes back through the list by keyboard sees every game below the bar', async ({
  browserName,
  page,
}) => {
  await keep(page, [], longGames(30));
  await page.goto('./#games');
  const { height } = (await page.getByRole('banner').boundingBox())!;
  await goOnTo(page, 30);
  await lineOf(page, 30).getByRole('link').focus();
  for (let number = 29; number > 0; number--) {
    await expect(lineOf(page, number)).toBeAttached();
    await page.keyboard.press(`Shift+${tabKey(browserName)}`);
    const game = lineOf(page, number).getByRole('link');
    await expect(game).toBeFocused();
    const top = (await game.boundingBox())!.y;
    expect(top, `game ${number}`).toBeGreaterThanOrEqual(height - 0.5);
  }
});

test('the list stays where it is when it goes on, and when somebody comes back to the window', async ({
  context,
  page,
}) => {
  // Here, every line is as high as any other.
  await page.setViewportSize({ width: 540, height: 640 });
  // They come and go in groups, and the last one of these is only half full.
  await keep(page, [], longGames(90));
  await page.goto('./#games');
  await expect(lineOf(page, 1)).toHaveAttribute('aria-setsize', '90');
  const topOf = async (number: number) => (await lineOf(page, number).boundingBox())!.y;
  for (const number of [17, 37, 57]) {
    await lineOf(page, number).evaluate((line) => line.scrollIntoView({ block: 'end' }));
    const top = await topOf(number);
    // There are more before anybody sees the last one of these, and those far above go.
    await expect(lineOf(page, number + 4)).toBeAttached();
    if (number > 40) await expect(lineOf(page, 1)).toBeHidden();
    expect(await topOf(number)).toBeCloseTo(top, 0);
  }

  const top = await topOf(57);
  const heightOf = (lines: number) =>
    page.getByRole('list').evaluate((list, lines) => list.scrollHeight / lines, lines);
  const height = await heightOf(90);
  const most = await page.evaluateHandle(countLines);
  const other = await context.newPage();
  await keep(other, [], longGames(100));
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(lineOf(page, 57)).toHaveAttribute('aria-setsize', '190');
  expect(await topOf(57)).toBeCloseTo(top, 0);
  expect(await heightOf(190)).toBeCloseTo(height, 0);
  await page.keyboard.press('End');
  await expect(lineOf(page, 190)).toBeInViewport();
  // The others only take their room, also when there are suddenly so many more.
  expect(await most.evaluate(({ lines }) => lines)).toBeLessThan(100);
  await page.keyboard.press('Home');
  await expect(lineOf(page, 1)).toBeInViewport();
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  test('everything fits while a game waits, and the buttons stay in their places', async ({
    page,
  }) => {
    // It looks at every step in many windows.
    test.slow();
    await page.goto('./#progress');
    // The last entry of a game says that the player has resigned.
    await readIn(page, toFile([], longGames(1).slice(0, -1)));
    await expect(status(page)).toHaveText('Neue oder weitergespielte Partien: 1');
    await page.goto('./#play');
    await expect(status(page)).toHaveText('Deine Partie gegen Gegner 1 ist noch nicht zu Ende');
    const places = async () => {
      await everythingFits(page, '#play, a game');
      await page.setViewportSize({ width: 360, height: 640 });
      const always = (await inGame(page).all()).slice(0, 3);
      expect(always).toHaveLength(3);
      return Promise.all(always.map((thing) => thing.boundingBox()));
    };
    const waiting = await places();
    await largeLettersFit(page);
    await button(page, 'Neue Partie').click();
    await expect(button(page, 'Ja, abbrechen')).toBeVisible();
    expect(await places()).toEqual(waiting);
    await largeLettersFit(page);
    await button(page, 'Nein, behalten').click();
    await button(page, 'Partie fortsetzen').click();
    await expect(button(page, 'Aufgeben')).toBeVisible();
    // These are other buttons, but the board is the same.
    const playing = await places();
    expect(playing[0]).toEqual(waiting[0]);
    // From now on, nothing can be kept.
    await page.evaluate(fillStorage);
    await button(page, 'Aufgeben').click();
    await button(page, 'Ja, aufgeben').click();
    await expect(page.getByRole('alert')).toHaveText('Nicht gespeichert');
    // None of the texts there is longer.
    await status(page).evaluate((one, text) => (one.textContent = text), de.fiftyMoves);
    expect(await places()).toEqual(playing);
    await largeLettersFit(page);
    // Before the next game, it still says so.
    await button(page, 'Noch eine Partie').click();
    await expect(page.getByRole('alert')).toHaveText('Nicht gespeichert');
    const refused = page.getByRole('link', { name: 'Partien einlesen' });
    await expect(refused).toBeDisabled();
    // The keyboard gets there all the same, and stays.
    await refused.focus();
    await expect(refused).toBeFocused();
    await largeLettersFit(page);
  });

  test('no line of the list begins with a comma, and a long text fits next to an old game', async ({
    page,
  }) => {
    await page.goto('./#progress');
    await readIn(page, toFile([], longGames(1)));
    await expect(status(page)).toHaveText('Neue oder weitergespielte Partien: 1');
    await page.goto('./#games');
    await expect(games(page)).toHaveCount(1);
    const shrinkAgain = await enlargeLetters(page);
    expect(await page.evaluate(widthsWithCommaAhead)).toEqual([]);
    await shrinkAgain();
    await games(page).first().getByRole('link').click();
    await expect(status(page)).toHaveText('Du hast aufgegeben');
    // None of the texts there is longer.
    await status(page).evaluate((one, text) => (one.textContent = text), de.fiftyMoves);
    await everythingFits(page, '#games/…, a review');
    await largeLettersFit(page);
  });
});

/**
 * Runs in the page with all games: at which of many widths a line begins with the comma between the
 * date and the time. With the font of a Mac, that happened to every date in large letters. The font
 * of the tests only shows it where a date has too little room.
 */
function widthsWithCommaAhead(): number[] {
  const place = document.querySelector<HTMLElement>('[role=list] small')!;
  const date = place.firstChild as Text;
  const comma = date.data.indexOf(',');
  const range = document.createRange();
  const topOf = (at: number) => {
    range.setStart(date, at);
    range.setEnd(date, at + 1);
    return range.getBoundingClientRect().top;
  };
  const widths = Array.from({ length: 200 }, (_, i) => 100 + i);
  const found = widths.filter((width) => {
    place.style.width = `${width}px`;
    return topOf(comma) > topOf(comma - 1);
  });
  place.removeAttribute('style');
  return found;
}
