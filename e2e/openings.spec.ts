import { setTimeout } from 'node:timers/promises';
import { expect, test, type Page } from '@playwright/test';
import { begin, play } from '../src/game/game.test-support';
import { ScreenBoard } from './support/board';
import { replaceEngine } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';
import { speak } from './support/language';
import { gamesAlike, manyGames, threeGames } from './support/openings';
import { failToRead, keep } from './support/progress';
import { bringGame, keptAs, openGame } from './support/review';
import { arrow, isCalled } from './support/tabs';
import { everythingInReach, nothingOutside } from './support/window';

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

/** The file with the names of all openings. */
const names = /\/openings-[\w-]{8}\.json$/;

const najdorf = 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6';
/** No opening has a longer name. */
const longest = 'c2c4 e7e5 b1c3 g8f6 g2g3 b8c6 f1g2 d7d6 d2d3 f8e7 g1f3 e8g8';

/** A game with these moves, at the end of which White resigns. */
const lostGame = (moves: string) => play(begin('white'), moves).resign();

/** What stands between the last heading of a review and the moves. */
const opening = (page: Page) =>
  page.getByRole('heading', { name: /^(Moves|Züge)$/ }).locator('+ p');

test('the review names the opening above the moves, from its first moment on', async ({ page }) => {
  await replaceEngine(page, goodMoves([najdorf]));
  await bringGame(page, lostGame(najdorf));
  // The names are the last to arrive.
  await page.route(names, async (route) => {
    await setTimeout(500);
    await route.continue();
  });
  const first = page.evaluate(
    () =>
      new Promise<string>((done) => {
        const watch = () => {
          const list = document.querySelector<HTMLElement>('.list');
          if (list) done(list.innerText);
          else requestAnimationFrame(watch);
        };
        watch();
      }),
  );
  await page.goto('./#games/one');
  expect(await first).toContain('Sicilian Defense: Najdorf Variation');
  await expect(opening(page)).toHaveText('Sicilian Defense: Najdorf Variation');
  await speak(page, 'Deutsch');
  await expect(opening(page)).toHaveText('Sizilianische Verteidigung: Najdorf-Variante');
});

test('if the names cannot be loaded, the review is there all the same', async ({ page }) => {
  await replaceEngine(page, goodMoves([najdorf]));
  await page.route(names, (route) => route.abort());
  await openGame(page, lostGame(najdorf));
  await expect(page.getByRole('button', { name: 'e4', exact: true })).toBeVisible();
  await expect(opening(page)).toBeHidden();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the review has room for the longest name', async ({ page }) => {
  test.slow();
  await replaceEngine(page, goodMoves([longest]));
  await openGame(page, lostGame(longest));
  const name = "King's English Variation, Four Knights Variation, Fianchetto Line, with .. d6, Be7";
  await expect(opening(page)).toHaveText(`English Opening: ${name}`);
  await everythingInReach(page, '#games/…, a review');
});

/** The openings on the profile that the player has had with one side. */
const own = (page: Page, side: string) =>
  page.getByRole('region', { name: side }).getByRole('listitem');

/** Runs in the page: somebody comes back to its window. */
const lookAgain = () => window.dispatchEvent(new Event('focus'));

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    test.use({ viewport });

    test('the profile leads to an opening, and that to its games', async ({ page }) => {
      const inGerman = () => speak(page, 'Deutsch');
      const inEnglish = () => speak(page, 'English');
      const says = async (side: string, words: string) =>
        await expect(own(page, side)).toHaveText([words], { useInnerText: true });
      const title = page.getByRole('heading', { level: 1 });
      const back = arrow(page);
      const board = new ScreenBoard(page);
      await keep(page, [], threeGames);

      await page.goto('./#profile');
      const few = 'says little so far';
      await says(
        'With White',
        `Bishop's Opening 1 won, 1 lost · ${few} · afterwards better 2 games`,
      );
      await says('With Black', `Ruy Lopez 1 lost · ${few} · afterwards slightly worse 1 game`);
      await inGerman();
      const wenig = 'sagt noch wenig';
      const white = `Läuferspiel 1 gewonnen, 1 verloren · ${wenig} · danach besser 2 Partien`;
      await says('Mit Weiß', white);
      const black = `Spanische Partie 1 verloren · ${wenig} · danach etwas schlechter 1 Partie`;
      await says('Mit Schwarz', black);

      await own(page, 'Mit Schwarz').getByRole('link').click();
      await expect(title).toHaveText('Spanische Partie');
      board.bottom = 'black';
      await board.shows('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R');
      await expect(back).toHaveAccessibleName('Zurück zu Profil');
      await back.click();
      await own(page, 'Mit Weiß').getByRole('link').click();
      await expect(title).toHaveText('Läuferspiel');
      await inEnglish();
      await expect(title).toHaveText("Bishop's Opening");
      board.bottom = 'white';
      await board.shows('rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR');

      const games = page.getByRole('listitem');
      await expect(games).toHaveText([/^Opponent 1\s.*Won\s*$/, /^Opponent 1\s.*Lost\s*$/]);
      await games.first().getByRole('link').click();
      await expect(opening(page)).toHaveText("Bishop's Opening");
      await inGerman();
      await expect(opening(page)).toHaveText('Läuferspiel');
      // From there, it goes back to the other games of the opening, also after an analysis.
      await expect(back).toHaveAccessibleName('Zurück zu Eröffnung');
      await page.getByRole('main').getByRole('link', { name: 'Analysieren' }).click();
      await expect(back).toHaveAccessibleName('Zurück zu Rückblick');
      await page.getByRole('button', { name: 'Neu anfangen' }).click();
      await expect(back).toBeHidden();
      await page.goBack();
      await expect(back).toHaveAccessibleName('Zurück zu Rückblick');
      await back.click();
      await expect(back).toHaveAccessibleName('Zurück zu Eröffnung');
      await back.click();
      await expect(back).toHaveAccessibleName('Zurück zu Profil');
      await expect(title).toHaveText('Läuferspiel');

      await page.goto('./#games');
      await games.first().getByRole('link').click();
      await expect(back).toHaveAccessibleName('Zurück zu Deine Partien');
    });
  });
}

test('the most frequent openings come first, and the others on request', async ({ page }) => {
  await page.clock.install();
  await keep(page, [], manyGames);
  // The app looks through ten games at once, and rests before each of the others.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.goto('./#profile');
  const white = own(page, 'With White');
  const [bishops, blumenfeld, ...others] = [
    /^Bishop's Opening\s.*3 games\s*$/,
    /^Blumenfeld Countergambit Accepted\s.*3 games\s*$/,
    /^Grob Opening\s.*1 game\s*$/,
    /^Bird Opening\s.*1 game\s*$/,
    /^Polish Opening\s.*1 game\s*$/,
    /^English Opening\s.*1 game\s*$/,
  ];
  const showAll = /^Show all \d\s*$/;
  await expect(white).toHaveText([bishops!, blumenfeld!, ...others.slice(0, 3), showAll]);
  // These numbers are too small, and the page says so before anybody reads them.
  const looking = /Openings\s*Still looking through some of your games\s*With White/;
  await expect(page.getByRole('main')).toHaveText(looking, { useInnerText: true });
  // So does the page of an opening that is not among them, next to an empty board.
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./#profile/white/Nimzo-Indian%20Defense');
  const status = page.getByRole('status');
  await expect(status).toHaveText('Still looking through some of your games');
  await nothingOutside(page);
  const place = page.locator('.board').first();
  const before = await place.boundingBox();
  // Next to one that is among them, it does not take the others for games that nobody can read.
  await page.goto('./#profile/white/Bishop%27s%20Opening');
  await isCalled(page, "Bishop's Opening");
  await expect(status).toHaveText('Still looking through some of your games');
  await expect(page.getByRole('alert')).toBeHidden();
  await page.goBack();

  await page.clock.resume();
  await isCalled(page, 'Nimzo-Indian Defense');
  expect(await place.boundingBox()).toEqual(before);
  await expect(status).toBeHidden();
  await arrow(page).click();
  const nimzo = 'Nimzo-Indian Defense 1 won, 1 drawn, 1 lost, 1 abandoned';
  await expect(white.first()).toHaveText(`${nimzo} · says little so far 4 games`, {
    useInnerText: true,
  });
  await expect(white).toHaveText([/^Nimzo/, bishops!, blumenfeld!, ...others.slice(0, 2), showAll]);
  await expect(status).toBeHidden();
});

test('the other openings come to where the button was, and nobody opens one by mistake', async ({
  page,
}) => {
  await keep(page, [], manyGames);
  await page.goto('./#profile');
  const white = own(page, 'With White');
  const all = page.getByRole('button', { name: 'Show all 7' });
  await all.dblclick();
  await expect(white).toHaveCount(7);
  await expect(all).toBeHidden();
  await expect(page).toHaveURL(/#profile$/);

  // With a key, one goes on from there.
  await page.reload();
  await all.press('Enter');
  await expect(white.nth(5).getByRole('link')).toBeFocused();
});

test('nothing moves when the openings arrive', async ({ page }) => {
  await keep(page, [], threeGames);
  const { promise: held, resolve: letGo } = Promise.withResolvers<void>();
  await page.route(names, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./#profile');
  const words = page.getByText(/^(Openings|comes from your own games)$/);
  await expect(words).toHaveCount(2);
  const places = async () => await Promise.all((await words.all()).map((one) => one.boundingBox()));
  const before = await places();
  letGo();
  await expect(own(page, 'With White')).toHaveCount(1);
  expect(await places()).toEqual(before);
});

test('an opening has a row for each of its games, however many there are', async ({ page }) => {
  await keep(page, [], gamesAlike(21));
  await page.goto('./#profile/white/Bishop%27s%20Opening');
  const games = page.getByRole('listitem');
  await expect(games).toHaveCount(20);
  // The other one is there before anybody gets to the end. Only the list scrolls, and it is not high.
  await games.nth(18).evaluate((row) => row.scrollIntoView({ block: 'end' }));
  await expect(games).toHaveCount(21);
});

test('if the names cannot be loaded, the profile says so, and the player can try again', async ({
  page,
}) => {
  await keep(page, [], threeGames);
  await page.route(names, (route) => route.abort());
  await page.goto('./#profile');
  await expect(page.getByRole('alert')).toHaveText('Your openings could not be loaded');
  await expect(page.getByText('Strategy')).toBeVisible();
  await page.unroute(names);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(own(page, 'With White')).toHaveCount(1);
});

test('if some games cannot be read, no page claims that the others are all', async ({ page }) => {
  await keep(page, [], manyGames);
  // The app reads the latest ten together, and this is one of them.
  await page.evaluate(failToRead, { which: 'g13' });
  await page.goto('./#profile');
  const alert = page.getByRole('alert');
  await expect(alert).toHaveText('Your games could not be loaded');
  const nimzo = own(page, 'With White');
  await expect(nimzo).toHaveText(/^Nimzo-Indian Defense\s.*4 games\s*$/);
  await nimzo.getByRole('link').click();
  await isCalled(page, 'Nimzo-Indian Defense');
  const games = page.getByRole('listitem');
  await expect(games).toHaveCount(4);
  await expect(alert).toHaveText('Your games could not be loaded');

  // And now nobody knows which games there are.
  await page.evaluate(failToRead, { which: 'beginning', times: 1 });
  await page.evaluate(lookAgain);
  await expect(games).toHaveCount(0);
  await expect(alert).toHaveText('Your games could not be loaded');

  // As soon as somebody knows, the opening is back. Nobody says before that it does not exist.
  const said = await page.evaluateHandle(() => {
    const main = document.querySelector('main')!;
    const said: string[] = [];
    const listen = new MutationObserver(() => said.push(main.innerText));
    listen.observe(main, { childList: true, subtree: true, characterData: true });
    return said;
  });
  await page.evaluate(lookAgain);
  await expect(games).toHaveCount(4);
  const all = await said.evaluate((said) => said.join('\n'));
  expect(all).toContain('Nimzo-Indian Defense');
  expect(all).not.toContain('There is no such opening here');
});

test('as long as the profile cannot read everything, it says so exactly once', async ({ page }) => {
  await replaceEngine(page, ...findingsFor('e2e4', 'white'));
  await keep(page, [], manyGames);
  // The app knows this one even if it cannot read anything.
  await beginGame(page, sensible, 'black');
  const status = page.getByRole('status');
  await expect(status).toHaveText('It is your turn');
  await page.getByRole('button', { name: 'Resign' }).click();
  await page.getByRole('button', { name: 'Yes, resign' }).click();
  await expect(status).toHaveText('You have resigned');
  await page.evaluate(failToRead, { which: 'g13' });
  await page.goto('./#profile');
  await expect(own(page, 'With Black')).toHaveCount(1);
  const white = own(page, 'With White');
  await expect(white).toHaveCount(2);
  await expect(page.getByRole('alert')).toHaveText('Your games could not be loaded');
  const alerts = await page.evaluateHandle(() => {
    const main = document.querySelector('main')!;
    const counts = new Set<number>();
    const look = () => counts.add(main.querySelectorAll('[role=alert]').length);
    look();
    new MutationObserver(look).observe(main, { childList: true, subtree: true });
    return counts;
  });
  // For once, it does not even know which games there are.
  await page.evaluate(failToRead, { which: 'beginning', times: 1 });
  for (const count of [0, 2]) {
    await page.evaluate(lookAgain);
    await expect(white).toHaveCount(count);
  }
  expect(await alerts.evaluate((counts) => [...counts])).toEqual([1]);
});

test('whoever gives up before the first move has not had any opening', async ({ page }) => {
  await keep(page, [], keptAs('one', begin('white').resign()));
  await page.goto('./#profile');
  await expect(page.getByText('comes from your own games')).toBeVisible();
  // Such an address may come from another device.
  await page.goto('./#profile/white/Sicilian%20Defense');
  await expect(page.getByText('There is no such opening here')).toBeVisible();
});

test('beside the board, the arrow of a game stays with its result, however long that is', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 790 });
  await keep(page, [], manyGames);
  await page.goto('./#profile/white/Nimzo-Indian%20Defense');
  const game = page.getByRole('link', { name: 'Abandoned' });
  const result = (await game.getByText('Abandoned').boundingBox())!;
  const arrowBeside = (await game.locator('svg').boundingBox())!;
  const middle = arrowBeside.y + arrowBeside.height / 2;
  expect(arrowBeside.x).toBeGreaterThan(result.x + result.width);
  expect(middle).toBeGreaterThan(result.y);
  expect(middle).toBeLessThan(result.y + result.height);
});

for (const hasFinger of [false, true]) {
  test.describe(hasFinger ? 'with a finger' : 'with a mouse', () => {
    test.use({
      viewport: { width: 360, height: 640 },
      hasTouch: hasFinger,
      isMobile: hasFinger,
    });

    test('the longest name and the most that is said about it fit on a phone', async ({ page }) => {
      await keep(page, [], manyGames);
      await page.goto('./#profile/white/Blumenfeld%20Countergambit%20Accepted');
      await isCalled(page, 'Blumenfeld Countergambit Accepted');
      // German has the longer words.
      await speak(page, 'Deutsch');
      const most =
        '1 gewonnen, 1 unentschieden, 1 verloren, 1 abgebrochen · sagt noch wenig · danach im Schnitt etwas schlechter';
      await page.getByText('3 verloren').evaluate((text, most) => (text.textContent = most), most);
      await nothingOutside(page);
    });
  });
}
