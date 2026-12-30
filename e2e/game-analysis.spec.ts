import { expect, test, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import type { Game } from '../src/game/game';
import { begin, play } from '../src/game/game.test-support';
import { analysisOf } from '../src/game/place';
import { moves, status } from './support/analysis';
import { ScreenBoard, START } from './support/board';
import { replaceEngine } from './support/engine';
import { bringGame, openGame, reviewedGame } from './support/review';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Where the player is in the review. */
const slider = (page: Page) => page.getByRole('slider');
const analyse = (page: Page) => page.getByRole('link', { name: 'Analyse' });
/** The link at the top of every page. */
const up = (page: Page) => page.getByRole('banner').getByRole('link');

/** The pieces after so many half-moves of the game. */
const after = ({ line }: Game, ply: number) => makeBoardFen(line.at(ply).position.board);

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
      await expect(up(page)).toHaveText('Review');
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

test('the way back leads to the same place in the review, and from there where it did before', async ({
  page,
}) => {
  await replaceEngine(page);
  const game = reviewedGame('white');
  await openGame(page, game);
  const board = new ScreenBoard(page);
  for (const [ply, goBack] of [
    [21, () => up(page).click()],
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
    await expect(up(page)).toHaveText('Your games');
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
  await up(page).click();
  await expect(page.getByText('This game is not here')).toBeVisible();
  await expect(up(page)).toHaveText('Your games');
});
