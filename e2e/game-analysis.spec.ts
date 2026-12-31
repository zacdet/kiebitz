import { expect, test, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import { makeUci } from 'chessops/util';
import type { Game } from '../src/game/game';
import { allMoves, begin, move, play } from '../src/game/game.test-support';
import { analysisOf, reviewOf } from '../src/game/place';
import { best, bestMoves, moves, status } from './support/analysis';
import { ScreenBoard, START } from './support/board';
import { replaceEngine } from './support/engine';
import { bringGame, openGame, reviewedGame } from './support/review';
import { arrow } from './support/tabs';
import { everythingFits, largeLettersFit, nothingOutside, tenWindows } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Where the player is in the review. */
const slider = (page: Page) => page.getByRole('slider');
const analyse = (page: Page) => page.getByRole('main').getByRole('link', { name: 'Analyse' });

/** The pieces after so many half-moves of the game. */
const after = ({ line }: Game, ply: number) => makeBoardFen(line.at(ply).position.board);

/** Opens the analysis board with this game after so many half-moves, from the side of the player. */
async function openAt(
  page: Page,
  game: Game,
  ply: number,
  ...findings: string[][]
): Promise<ScreenBoard> {
  await replaceEngine(page, ...findings);
  await bringGame(page, game);
  await page.goto(`./${analysisOf({ id: 'one', ply })}`);
  const board = new ScreenBoard(page);
  board.bottom = game.beginning.player;
  await board.shows(after(game, ply));
  return board;
}

/** The numbers of those entries in the list of moves that have a line below them. */
const underlined = (page: Page) =>
  page
    .getByRole('list', { name: 'Moves' })
    .getByRole('listitem')
    .evaluateAll((all) =>
      all
        .filter((entry) => parseFloat(getComputedStyle(entry).borderBottomWidth) > 0)
        .map((entry) => entry.textContent!.match(/\d+(\.|…)/)![0]),
    );

for (const player of ['white', 'black'] as const) {
  test(`the whole game comes along, and ${player} sits at the bottom`, async ({ page }) => {
    const game = reviewedGame(player);
    await replaceEngine(page);
    await openGame(page, game);
    const board = new ScreenBoard(page);
    board.bottom = player;
    await slider(page).fill('21');
    await analyse(page).click();

    const isThere = async () => {
      await expect(arrow(page)).toHaveAccessibleName('Back to Review');
      await board.shows(after(game, 21));
      await expect(moves(page)).toHaveCount(game.line.ply);
      await expect(moves(page).nth(20)).toHaveAttribute('aria-current');
    };
    await isThere();
    await button(page, 'To the end').click();
    await board.shows(after(game, game.line.ply));
    await expect(button(page, 'Forward')).toBeDisabled();
    await button(page, 'To the start').click();
    await board.shows(START);
    await expect(button(page, 'Back')).toBeDisabled();
    await page.reload();
    await isThere();
  });
}

test('whoever starts over leaves the game, and still sits on the same side', async ({ page }) => {
  const game = reviewedGame('black');
  const board = await openAt(page, game, 21);
  await button(page, 'Start over').click();
  await board.shows(START);
  await expect(arrow(page)).toBeHidden();
  await board.play('e2e4');
  await expect(moves(page)).toHaveCount(1);
  await expect(button(page, 'Back to the game')).toBeHidden();
  await page.goBack();
  await board.shows(after(game, 21));
  await expect(moves(page)).toHaveCount(game.line.ply);
});

test('so does whoever sets up a position, unless they cancel that', async ({ page }) => {
  const game = reviewedGame('black');
  const board = await openAt(page, game, 21);
  await board.play('b7b6');
  await button(page, 'Set up position …').click();
  await arrow(page).click();
  await expect(moves(page)).toHaveCount(22);
  await expect(button(page, 'Back to the game')).toBeVisible();

  await button(page, 'Set up position …').click();
  await button(page, 'Done').click();
  await expect(arrow(page)).toBeHidden();
  await board.shows(makeBoardFen(game.line.at(21).play(move('b7b6')).position.board));
  await expect(moves(page)).toHaveCount(0);
  await page.goBack();
  await board.shows(after(game, 21));
  await expect(moves(page)).toHaveCount(game.line.ply);
});

test('the way back leads to the same place in the review, and from there where it did before', async ({
  page,
}) => {
  await replaceEngine(page);
  const game = reviewedGame('white');
  await openGame(page, game);
  const board = new ScreenBoard(page);
  for (const [ply, goBack] of [
    [21, () => arrow(page).click()],
    [34, () => page.goBack()],
  ] as const) {
    await slider(page).fill(`${ply}`);
    await analyse(page).click();
    await expect(moves(page)).toHaveCount(game.line.ply);
    await button(page, 'To the start').click();
    await board.shows(START);
    await goBack();
    await expect(slider(page)).toHaveValue(`${ply}`);
    await board.shows(after(game, ply));
    await expect(arrow(page)).toHaveAccessibleName('Back to Your games');
  }
});

test('moves of one’s own take nothing away from the game, and it comes back where they begin', async ({
  page,
}) => {
  const game = reviewedGame('white');
  const board = await openAt(page, game, 21);
  // This is how the game goes on.
  await board.play('a7a6');
  await board.shows(after(game, 22));
  await expect(moves(page)).toHaveCount(game.line.ply);
  await expect(button(page, 'Back to the game')).toBeHidden();

  await button(page, 'Back').click();
  await board.play('b7b6 f3h3');
  await expect(moves(page)).toHaveCount(23);
  await expect(moves(page).nth(20)).toHaveAccessibleName('Castles short');
  await expect(moves(page).nth(21)).toHaveAccessibleName('b6, own move');
  await expect(moves(page).nth(22)).toHaveAccessibleName('queen h3, own move');
  expect(await underlined(page)).toEqual(['11…', '12.']);
  // It does not matter where the board is by then.
  await button(page, 'To the start').click();
  await board.shows(START);
  await button(page, 'Back to the game').press('Enter');
  await board.shows(after(game, 21));
  await expect(moves(page)).toHaveCount(game.line.ply);
  await expect(moves(page).nth(20)).toHaveAttribute('aria-current');
  // Without a mouse, one goes on from there.
  await expect(moves(page).nth(20)).toBeFocused();
  expect(await underlined(page)).toEqual([]);
  await expect(button(page, 'Back to the game')).toBeHidden();

  // They are only there as long as the page is.
  await board.play('b7b6');
  await expect(moves(page)).toHaveCount(22);
  await page.reload();
  await board.shows(after(game, 21));
  await expect(moves(page)).toHaveCount(game.line.ply);
});

test('after more moves than the game has, both boards show its end', async ({ page }) => {
  const game = reviewedGame('white');
  await replaceEngine(page);
  await bringGame(page, game);
  const board = new ScreenBoard(page);
  for (const address of [analysisOf, reviewOf]) {
    await page.goto(`./${address({ id: 'one', ply: 999 })}`);
    await board.shows(after(game, game.line.ply));
    await expect(moves(page).last()).toHaveAttribute('aria-current');
  }
});

test('where there is no such game, or one that is not over yet, the page says so', async ({
  page,
}) => {
  await replaceEngine(page);
  await bringGame(page, play(begin('white'), 'e2e4 e7e5'));
  await page.goto(`./${analysisOf({ id: 'one', ply: 1 })}`);
  await expect(page.getByText('Not over yet')).toBeVisible();
  // Nobody gets any help while a game goes on.
  await expect(status(page)).toBeHidden();
  await page.goto(`./${analysisOf({ id: 'another', ply: 1 })}`);
  await expect(page.getByText('This game is not here')).toBeVisible();
  await arrow(page).click();
  await expect(page.getByText('This game is not here')).toBeVisible();
  await expect(arrow(page)).toHaveAccessibleName('Back to Your games');
});

/** A game of 100 moves for each side. In none of them there is any plan, and then Black resigns. */
function longGame(): Game {
  let game = begin('black');
  for (let i = 0; game.line.ply < 200; i++) {
    const possible = allMoves(game.line.position);
    const next = game.play(move(possible[i % possible.length]!), 2500);
    if (!next.end) game = next;
  }
  return game.resign();
}

/** A move that is possible after so many half-moves, but not the one of the game. */
function anotherMove({ line }: Game, ply: number): string {
  const { position, rest } = line.at(ply);
  return allMoves(position).find((uci) => uci !== makeUci(rest[0]!))!;
}

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  for (const viewport of [
    { width: 360, height: 640 },
    // The Mac app when it is opened for the first time, as far as a small screen has room for it
    { width: 800, height: 790 },
    { width: 1280, height: 720 },
  ]) {
    test.describe(`in a window of ${viewport.width} x ${viewport.height} pixels`, () => {
      test.use({ viewport });

      test('only the moves of a long game scroll, and the board never moves', async ({ page }) => {
        const game = longGame();
        const board = await openAt(page, game, 100);
        const list = page.locator('.moves');
        const current = list.locator('[aria-current]');
        const back = button(page, 'Zurück zur Partie');
        const places = async () => ({
          board: await board.box(),
          list: (await list.boundingBox())!.y,
          // What comes after it
          flip: await button(page, 'Brett drehen').boundingBox(),
        });
        const before = await places();
        const nothingMoves = async () => {
          expect(await places()).toEqual(before);
          await nothingOutside(page);
          await expect(current).toBeInViewport({ ratio: 1 });
          const { clientWidth, scrollWidth } = await list.evaluate((element) => ({
            clientWidth: element.clientWidth,
            scrollWidth: element.scrollWidth,
          }));
          expect(scrollWidth, 'nobody has to scroll to the side').toBe(clientWidth);
        };
        await nothingMoves();
        await expect(moves(page)).toHaveCount(200);
        await button(page, 'Zum Ende').click();
        await expect(moves(page).last()).toHaveAttribute('aria-current');
        await nothingMoves();

        await moves(page).nth(149).click();
        await board.play(anotherMove(game, 150));
        await expect(back).toBeVisible();
        await expect(moves(page)).toHaveCount(151);
        await nothingMoves();
        // The list has more room again as soon as the button is gone. So another move may be under
        // the mouse, and the second click of a double click must not go there.
        await button(page, 'Zurück').click();
        await back.dblclick();
        await expect(moves(page)).toHaveCount(200);
        await expect(back).toBeHidden();
        await expect(moves(page).nth(149)).toHaveAttribute('aria-current');
        await nothingMoves();
      });
    });
  }

  for (const hasTouch of [false, true]) {
    test.describe(hasTouch ? 'with a finger' : 'with a mouse', () => {
      test.use({ hasTouch });

      test('of 100 moves for each side, only the list scrolls in every window', async ({
        page,
      }) => {
        const board = await openAt(page, longGame(), 100, bestMoves);
        await expect(best(page)).toHaveCount(3);
        const others = ['Stellung aufbauen …', 'Screenshot öffnen …', 'Neu anfangen'];
        const inSight = [
          status(page),
          ...(await best(page).all()),
          ...others.map((name) => button(page, name)),
          button(page, 'Zum Ende'),
        ];
        for (const size of tenWindows) {
          await test.step(`${size.width} x ${size.height}`, async () => {
            await page.setViewportSize(size);
            await expect(() => nothingOutside(page)).toPass({ timeout: 2_000 });
            // WebKit may cut off a fraction of a pixel.
            for (const one of inSight) await expect(one).toBeInViewport({ ratio: 0.99 });
            const scrolling = await page.evaluate(() =>
              [...document.querySelectorAll('main *')]
                .filter((one) => /auto|scroll/.test(getComputedStyle(one).overflowY))
                .filter((one) => one.scrollHeight > one.clientHeight)
                .map((one) => one.className.split(' ')[0]),
            );
            expect(scrolling).toEqual(['moves']);
            // So many moves of the game one can see at once.
            const list = page.locator('.moves');
            const { height } = (await list.boundingBox())!;
            expect(height).toBeGreaterThanOrEqual(80);
            await expect(list.locator('[aria-current]')).toBeInViewport({ ratio: 1 });
          });
        }
        await board.shows(after(longGame(), 100));
      });
    });
  }

  test('in a window of another size, the move on the board stays in sight', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const board = await openAt(page, longGame(), 150);
    const current = page.locator('.moves [aria-current]');
    await expect(current).toBeInViewport({ ratio: 1 });
    // The first of these has room for fewer lines, and the second one for fewer moves in each.
    for (const [width, height] of [
      [800, 790],
      [360, 640],
    ] as const) {
      const before = await board.box();
      await page.setViewportSize({ width, height });
      await expect.poll(() => board.box()).not.toEqual(before);
      await expect(current).toBeInViewport({ ratio: 1 });
    }
  });

  test('nobody has to scroll to get back to the game, and with large letters nothing lies on anything else', async ({
    page,
  }) => {
    const game = longGame();
    const board = await openAt(page, game, 150);
    await board.play(anotherMove(game, 150));
    await expect(button(page, 'Zurück zur Partie')).toBeVisible();
    await everythingFits(page, '#analysis');
    await largeLettersFit(page);
  });
});
