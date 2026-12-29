import { expect, test, type Page } from '@playwright/test';
import { INITIAL_FEN } from 'chessops/fen';
import type { Beginning } from '../src/game/entry';
import { playedAt } from '../src/home/played.test-support';
import { toFile } from '../src/progress/file';
import { knows, later, replaceEngine, tellLater, watchEngine } from './support/engine';
import {
  beginGame,
  blunderAgain,
  countedGames,
  findingsFor,
  foolsMate,
  goodMoves,
  sensible,
  stoppedAtDraw,
} from './support/game';
import { openHome, suggests, suggestsSomething, threeRounds } from './support/home';
import { keep, keepStorageBusy, readIn, save } from './support/progress';
import { goOnTo } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });
const isChosen = (page: Page, name: string) =>
  expect(button(page, name)).toHaveAttribute('aria-pressed', 'true');

const HOUR = 60 * 60 * 1000;

/** Checks what the profile says about the Elo, and that nobody has to scroll for it. */
async function profileSays(page: Page, name: string, elo: string, about: string): Promise<void> {
  await expect(page.getByRole('term').first()).toHaveText(name);
  const [number, words] = [0, 1].map((i) => page.getByRole('definition').nth(i));
  await expect(number!).toHaveText(elo);
  await expect(words!).toHaveText(about);
  for (const one of [number!, words!]) await expect(one).toBeInViewport({ ratio: 1 });
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    test.use({ viewport });

    test('the first game leads to an Elo, and the next opponent is already chosen', async ({
      page,
    }) => {
      await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
      const { play } = await beginGame(page, sensible, 'white');
      await play(foolsMate);
      await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
      await button(page, 'Another game').click();
      await isChosen(page, 'Opponent 3');
      await expect(page.getByText('Opponent: 1 is very easy, 3 suits you')).toBeVisible();

      await page.getByRole('link', { name: 'Your games' }).click();
      await expect(page.getByRole('listitem')).toContainText('Counts for the Elo');

      // Another program has found these numbers, by a search for the most likely strength.
      await page.goto('./#profile');
      await profileSays(
        page,
        'Elo against the computer',
        '960',
        'probably 1840 at most, from one game. ' +
          'It only holds against this computer and is no club rating.',
      );
      await expect(page.getByRole('term').nth(1)).toHaveText('Rating from puzzles');
      await button(page, 'Deutsch').click();
      await profileSays(
        page,
        'Elo gegen den Computer',
        '960',
        'wahrscheinlich höchstens 1840, aus einer Partie. ' +
          'Sie gilt nur gegen diesen Computer und ist keine Vereinszahl.',
      );
      await page.goto('./#play');
      await isChosen(page, 'Gegner 3');
      await expect(page.getByText('Gegner: 1 ist ganz leicht, 3 passt zu dir')).toBeVisible();
    });
  });
}

test('how strict the stops are depends on the Elo, and the number of games is there', async ({
  page,
}) => {
  await page.goto('./#progress');
  const games = countedGames(Date.now() - 9 * HOUR, [4, true], [4, false], [3, true]);
  await readIn(page, toFile(threeRounds(), games));
  await expect(status(page)).toHaveText('New results: 40 New or continued games: 3');
  await page.goto('./#profile');
  await expect(page.getByRole('definition').first()).toHaveText('1250');
  await expect(page.getByText('probably between 840 and 1660, from 3 games.')).toBeVisible();

  await page.goto('./#play');
  await isChosen(page, 'Opponent 4');
  await button(page, 'Stop at blunders').click();
  await expect(status(page)).toHaveText('It is your turn');
  await page.goto('./#progress');
  const { entries } = JSON.parse((await save(page)).content);
  expect(entries.find(({ halts }: Partial<Beginning>) => halts)).toMatchObject({
    kind: 'beginning',
    opponent: { number: 4, version: 1 },
    halts: true,
    strength: 1247,
  });
});

test('only the latest 50 games count, and the list says so about those before', async ({
  page,
}) => {
  await page.goto('./#progress');
  const games = Array.from({ length: 52 }, (_, i): [number, boolean] => [4, i % 2 > 0]);
  // There is one every hour, so the last one is still to come.
  await readIn(page, toFile([], countedGames(Date.now() - 50 * HOUR, ...games)));
  await expect(status(page)).toHaveText('New or continued games: 52');
  await page.goto('./#games');
  const list = page.getByRole('listitem');
  await goOnTo(page, 52);
  await expect(list.nth(0)).toContainText('Does not count: its date lies in the future');
  await expect(list.nth(1)).toContainText('Counts for the Elo');
  await expect(list.nth(50)).toContainText('Counts for the Elo');
  await expect(list.nth(51)).toContainText('No longer counts: only the latest 50 do');
  await page.goto('./#profile');
  await expect(page.getByText('from your latest 50 games')).toBeVisible();
});

test('after three rounds the start page suggests a game, and then goes on with the rounds', async ({
  page,
}) => {
  await page.clock.install();
  await openHome(page, threeRounds());
  const game = ['Game against opponent 4', 'After three rounds, a game is due: opponent 4 suits you.'] as const; // prettier-ignore
  await suggests(page, ...game);
  // Whoever has only had a look at another one gets the one that the start page has named.
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await button(page, `Opponent ${sensible}`).click();
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await (await suggests(page, ...game)).click();
  await isChosen(page, 'Opponent 4');
  await button(page, 'Play normally').click();
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await expect(status(page)).toHaveText('You have resigned');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect(page.getByRole('link', { name: /^Endgame: / })).toBeVisible();

  // Three rounds later in the same window, the game from before is no longer in the way.
  const later = [1, 2, 3].flatMap((i) =>
    playedAt(Date.now() + i * HOUR, { kind: 'mixed', round: `${i}` }, { tactics: [6, 10] }),
  );
  await page.clock.fastForward(4 * HOUR);
  await page.goto('./#progress');
  await readIn(page, toFile(later));
  await expect(status(page)).toHaveText('New results: 30');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await (await suggests(page, 'Game against opponent 3', 'After three rounds, a game is due: opponent 3 suits you.')).click(); // prettier-ignore
  await isChosen(page, 'Opponent 3');
});

test('a round of nothing but blunders makes room for another game as well', async ({ page }) => {
  await page.clock.install();
  await beginGame(page, sensible, 'white');
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await expect(status(page)).toHaveText('You have resigned');
  await page.clock.fastForward(HOUR);
  await page.goto('./#progress');
  await readIn(page, toFile([], blunderAgain(Date.now() + HOUR / 2)));
  await expect(status(page)).toHaveText('New or continued games: 1');
  await page.goto('./#play');
  await expect(button(page, 'Play normally')).toBeVisible();
});

test('a game that is not over yet comes before another one', async ({ page }) => {
  await page.goto('./#progress');
  // The last entry of a game says how it has ended.
  const goesOn = countedGames(Date.now() - 9 * HOUR, [2, false]).slice(0, -2);
  await readIn(page, toFile(threeRounds(), goesOn));
  await expect(status(page)).toHaveText('New results: 40 New or continued games: 1');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  const why = 'Your game against opponent 2 is not over yet.';
  await (await suggests(page, 'Go on with the game', why)).click();
  await expect(status(page)).toHaveText('Your game against opponent 2 is not over yet');
});

test('as long as nobody can read the games, the start page suggests a round', async ({ page }) => {
  await openHome(page, threeRounds());
  await page.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (name) {
      if (name === 'freibauer.games') throw new DOMException('It is broken', 'UnknownError');
      return open.call(this, name);
    };
  });
  await page.reload();
  await expect(page.getByRole('link', { name: /^Endgame: / })).toBeVisible();
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByRole('alert')).toHaveText('Your games could not be loaded');
});

test('whoever has chosen an opponent keeps it when the app finds out who suits them', async ({
  page,
}) => {
  await openHome(page, threeRounds());
  await suggests(page, 'Game against opponent 4', 'After three rounds, a game is due: opponent 4 suits you.'); // prettier-ignore
  const storage = await page.evaluateHandle(keepStorageBusy);
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  // The page waits for the storage, but only for a second.
  await expect(page.getByText('Opponent: 1 is very easy, 8 is very strong')).toBeVisible();
  await isChosen(page, 'Opponent 1');
  await button(page, 'Opponent 2').click();
  await storage.evaluate(({ release }) => release());
  await expect(page.getByText('Opponent: 1 is very easy, 4 suits you')).toBeVisible();
  await isChosen(page, 'Opponent 2');
});

test('as long as the games do not come, the rating has to do', async ({ page }) => {
  await openHome(page, threeRounds());
  await suggestsSomething(page);
  const storage = await page.evaluateHandle(keepStorageBusy, 'freibauer.games');
  await page.getByRole('link', { name: 'Profile' }).click();
  const rating = page.getByRole('definition').first();
  await expect(rating).toHaveText(/^1\d\d\d ± \d+$/);
  const [strength] = (await rating.textContent())!.split(' ');
  await page.goto('./#play');
  await isChosen(page, 'Opponent 4');
  await button(page, 'Stop at blunders').click();
  await expect(status(page)).toHaveText('It is your turn');
  await storage.evaluate(({ release }) => release());
  await page.goto('./#progress');
  const { entries } = JSON.parse((await save(page)).content);
  expect(entries[0]).toMatchObject({ halts: true, strength: Number(strength) });
});

/** Runs in the page: so many times, nobody can look through all games. */
function failToList(times: number): void {
  const { getAll } = IDBIndex.prototype;
  IDBIndex.prototype.getAll = function (kind, ...rest) {
    // It asks for several kinds of entries every time, and this is one of them.
    if (kind === 'beginning' && times-- > 0) throw new DOMException('It is broken', 'UnknownError');
    return getAll.call(this, kind, ...rest);
  };
}

test('how strong the player is does not change when the games cannot be read', async ({ page }) => {
  await page.goto('./#progress');
  const games = countedGames(Date.now() - 9 * HOUR, [6, true], [6, true], [6, true]);
  await readIn(page, toFile([], games));
  await expect(status(page)).toHaveText('New or continued games: 3');
  await page.evaluate(failToList, 1);
  await page.goto('./#play');
  await isChosen(page, 'Opponent 1');
  // It could not read them, so it looks once more before a game begins.
  await button(page, 'Stop at blunders').click();
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await expect(status(page)).toHaveText('You have resigned');
  // Now that does not help, but it still knows what it has read before.
  await page.evaluate(failToList, Infinity);
  await button(page, 'Another game').click();
  await isChosen(page, 'Opponent 6');
  await button(page, 'Stop at blunders').click();
  await expect(status(page)).toHaveText('It is your turn');
  await page.goto('./#progress');
  const { entries } = JSON.parse((await save(page)).content);
  const begun: (Beginning & { time: number })[] = entries.filter(
    ({ halts }: Partial<Beginning>) => halts,
  );
  // The same program as above has found these numbers.
  expect(begun.sort((a, b) => a.time - b.time)).toMatchObject([
    { opponent: { number: 1 }, strength: 2089 },
    { opponent: { number: 6 }, strength: 1874 },
  ]);
});

test('the next opponent is known right after a game, not only when the player asks', async ({
  page,
}) => {
  await replaceEngine(page, ...findingsFor(foolsMate, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white');
  await play('f2f3 e7e5');
  let storage = await page.evaluateHandle(keepStorageBusy);
  await board.play('g2g4');
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  // Once the end is kept, the app looks at this game.
  const warning = page.getByRole('alert');
  await expect(warning).toHaveText('Not saved');
  await storage.evaluate(({ release }) => release());
  await expect(warning).toBeHidden();
  storage = await page.evaluateHandle(keepStorageBusy);
  await button(page, 'Another game').click();
  await isChosen(page, 'Opponent 3');
});

test('what has come from a file since the last game counts before the next one as well', async ({
  page,
}) => {
  await beginGame(page, sensible, 'white');
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await expect(status(page)).toHaveText('You have resigned');
  await page.goto('./#progress');
  const games = countedGames(Date.now() - 9 * HOUR, [6, true], [6, true], [6, true]);
  await readIn(page, toFile([], games));
  await expect(status(page)).toHaveText('New or continued games: 3');
  await page.goto('./#play');
  await expect(status(page)).toHaveText('You have resigned');
  await page.evaluate(keepStorageBusy);
  await button(page, 'Another game').click();
  await isChosen(page, 'Opponent 6');
});

test('a draw at which a game has stopped counts as soon as the player wants another one', async ({
  page,
}) => {
  await page.goto('./#progress');
  await readIn(page, toFile([], stoppedAtDraw(Date.now() - HOUR)));
  await expect(status(page)).toHaveText('New or continued games: 1');
  await page.goto('./#play');
  await expect(status(page)).toHaveText(`Your game against opponent ${sensible} is not over yet`);
  await button(page, 'New game').click();
  await button(page, 'Yes, abandon it').click();
  await isChosen(page, 'Opponent 4');
});

test('the app does not look through all games more often than it has to', async ({ page }) => {
  // The engine finds nothing about the moves of the player until the game is over.
  const { knows: all } = goodMoves([foolsMate]);
  const first = later('score cp 0 nodes 1 pv f2f3');
  const findings = findingsFor(foolsMate, 'black');
  await replaceEngine(page, knows({ ...all, [INITIAL_FEN]: first }), ...findings);
  await keep(page, threeRounds());
  await page.goto('./#sources');
  const isSearching = await watchEngine(page);
  const looks = await page.evaluateHandle(() => {
    const looks = { count: 0 };
    const { getAll } = IDBIndex.prototype;
    IDBIndex.prototype.getAll = function (kind, ...rest) {
      // It asks for several kinds of entries every time, and this is one of them.
      if (kind === 'beginning') looks.count++;
      return getAll.call(this, kind, ...rest);
    };
    return looks;
  });
  const { play } = await beginGame(page, sensible, 'white');
  await play(foolsMate);
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  expect(await isSearching()).toBe(true);
  await tellLater(page);
  await expect.poll(isSearching).toBe(false);
  const lookAtList = async () => {
    await page.getByRole('link', { name: 'Your games' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
  };
  await lookAtList();
  // The game that is over is still there, and says all by itself since when.
  await page.goto('./#play');
  await expect(status(page)).toHaveText(`Checkmate, opponent ${sensible} has won`);
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await button(page, 'Another game').click();
  await lookAtList();
  // It looks for a game first, and then for blunders in all of them.
  await page.goto('./#start');
  await suggestsSomething(page);
  // There may be many megabytes of them, and the Mac app must not take too much memory for that.
  const why =
    'when the page opens, when the player comes back to the page and to the window, ' +
    'for another game, twice for the list, and once for the start page';
  expect(await looks.evaluate(({ count }) => count), why).toBe(7);
});
