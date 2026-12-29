import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import { exampleGames } from '../src/game/example-games.test-support';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import { ScreenBoard } from './support/board';
import { replaceEngine } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';
import { readIn } from './support/progress';
import { skipRest } from './support/review';

// The opponent has taken something, and the player does not take back. Wherever a game says why a move
// was wrong, it says that.

// This is where a sentence has the least room.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

const missed = { en: 'You have missed something.', de: 'Du hast etwas verpasst.' };
const notTakenBack = { en: 'You did not take back.', de: 'Du hast nicht zurückgeschlagen.' };
const notInGame = {
  en: 'In the game: You did not take back.',
  de: 'In der Partie: Du hast nicht zurückgeschlagen.',
};

/** The page says this in both languages, and neither of them needs more than two lines. */
async function says(page: Page, sentence: Locator, { en, de }: typeof missed): Promise<void> {
  for (const [text, other] of [
    [en, 'Deutsch'],
    [de, 'English'],
  ]) {
    await expect(sentence).toHaveText(text!);
    const lines = await sentence.evaluate((element) => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return new Set([...text.getClientRects()].map(({ top }) => Math.round(top))).size;
    });
    expect(lines, text).toBeLessThanOrEqual(2);
    await button(page, other!).click();
  }
}

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** The move there has an arrow, and the square where to take back a circle. */
const marks = (better: string) => [better, better.slice(2)].sort();

/** The review of a game with a single blunder says it. Three days later, the blunder comes again. */
async function lookBack(page: Page, before: string, better: string): Promise<ScreenBoard> {
  const board = new ScreenBoard(page);
  board.bottom = before.split(' ').length % 2 ? 'black' : 'white';
  await skipRest(page);
  await expect(page.locator('.blunders').getByRole('button')).toHaveCount(1);
  await page.locator('.blunders').getByRole('button').click();
  await board.watchUntil(async () => /The better move/.test(await status(page).innerText()));
  await says(page, page.locator('.blunders p'), notTakenBack);
  expect(await board.drawings()).toEqual(marks(better));

  await page.clock.fastForward(3 * DAY);
  await page.goto('./#practice/mistakes');
  await expect(page.getByRole('banner')).toContainText('1 of 1');
  await board.shows(after(before));
  return board;
}

test('a game that stops there only says what it was next to the solution', async ({ page }) => {
  /** Black has taken a pawn with the knight, and the queen could take it. */
  const before = 'e2e4 b8c6 d2d4 c6d4';
  /** What the real engine finds there, and after the player has moved the bishop instead. */
  const found: Record<string, WrittenFinding> = {
    [before]: { cp: 562, moves: 'd1d4 e7e6 g1f3 d7d5 f1e2 d5e4 d4d8 e8d8 f3g5 d8e8 g5e4' },
    [`${before} f1c4`]: { cp: 78, moves: 'd4c6 b1c3 e7e6 a2a3 g8f6 c4a2 a7a6 d1e2 c6d4 e2d1' },
  };
  const game = `${before} d1d4 e7e6`;
  await page.clock.install();
  await replaceEngine(page, goodMoves([game], found), ...findingsFor(game, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
  await play(before);
  await board.play('f1c4');
  await board.watchUntil(async () => /Find a better move/.test(await status(page).innerText()));
  await says(page, page.locator('.why'), missed);
  await button(page, 'Show solution').click();
  await says(page, page.locator('.why'), notTakenBack);
  expect(await board.drawings()).toEqual(marks('d1d4'));

  await button(page, 'Play on with it').click();
  await board.shows(after(game));
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await page.getByRole('link', { name: 'Review' }).click();
  await lookBack(page, before, 'd1d4');
  await board.play('f1c4');
  await button(page, 'Show solution').click();
  // It goes on by itself. Whoever goes back has as much time as they like.
  await board.shows(after(`${before} d1d4`));
  await button(page, 'Back').click();
  await expect.poll(() => board.drawings()).toEqual(marks('d1d4'));
  await says(page, page.locator('.why p'), notTakenBack);
});

test('a game out of a file, which has never stopped, says it as well', async ({ page }) => {
  const [{ id, looks, moves, ply }] = exampleGames as [(typeof exampleGames)[0]];
  const upTo = (count: number) => moves.split(' ', count).join(' ');
  // At any other move, the engine has nothing to say against it.
  const look = looks.at(-1)!;
  const known = goodMoves([moves], { [upTo(ply - 1)]: look.before, [upTo(ply)]: look.after });
  await page.clock.install();
  await replaceEngine(page, known);
  await page.goto('./#progress');
  await readIn(page, readFileSync('docs/example-games.json', 'utf8'));
  await expect(status(page)).toHaveText(`New or continued games: ${exampleGames.length}`);
  await page.goto(`./#games/${id}`);
  const board = await lookBack(page, upTo(ply - 1), 'e8f7');
  // Whoever takes back this time has not done so in the game.
  await board.play('e8f7');
  await expect(status(page)).toHaveText('Solved');
  // The board goes back to show why, and then on again.
  const [asked, solved] = [upTo(ply - 1), `${upTo(ply - 1)} e8f7`].map(after);
  await board.watchUntil((seen) => seen.includes(asked!) && seen.at(-1) === solved);
  await button(page, 'Back').click();
  await expect.poll(() => board.drawings()).toEqual(marks('e8f7'));
  await says(page, page.locator('.why p'), notInGame);
});
