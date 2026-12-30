import { expect, test, type Locator, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen, makeFen } from 'chessops/fen';
import { begin, play as playGame } from '../src/game/game.test-support';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import { ScreenBoard } from './support/board';
import { knows, later, replaceEngine, tellLater } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';
import { stopAfterWrongMove } from './support/puzzle';
import { openGame, skipRest } from './support/review';
import { says } from './support/why';

// After a blunder, the opponent wins something with a motif. Wherever the board shows their reply,
// the app says with which one, and arrows prove it.

// This is where a sentence has the least room.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Black does not see what the knight is up to. */
const before = 'e2e4 c7c5 g1f3 d7d6 f1c4 g8f6 f3g5';
const blunder = `${before} b8c6`;
const reply = `${blunder} g5f7`;
/** What the real engine finds before and after that. */
const found: Record<string, WrittenFinding> = {
  [before]: { cp: 49, moves: 'e7e6 d2d3 d6d5 e4d5 e6d5 c4b5 b8c6 e1g1 f8e7 b5c6 b7c6 f1e1' },
  [blunder]: { cp: 602, moves: 'g5f7 d8c7 f7h8 d6d5 e4d5 c7e5 e1f1 f6d5 b1c3 c8e6 d1e1 d5e3' },
};

const fork = {
  en: 'Fork: The enemy knight attacks your queen and rook.',
  de: 'Gabel: Der gegnerische Springer greift Dame und Turm an.',
};
const forkInGame = { en: `In the game: ${fork.en}`, de: `In der Partie: ${fork.de}` };

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** What is drawn there while the clock stands still. To look at it takes a picture or two. */
async function drawings(page: Page, board: ScreenBoard, colour: 'red' | 'blue'): Promise<string[]> {
  const [drawn] = await Promise.all([board.drawings(colour), page.clock.runFor(100)]);
  return drawn;
}

/** After the blunder comes the reply, with the sentence next to it and what proves it. */
async function showsFork(page: Page, board: ScreenBoard, sentence: Locator): Promise<void> {
  // The clock only goes on step by step, so that nothing is over before it is seen.
  await stopAfterWrongMove(page);
  await board.watchUntil((seen) => seen.at(-1) === after(reply));
  expect(await drawings(page, board, 'red')).toEqual(['f7d8', 'f7h8']);
  expect(await drawings(page, board, 'blue'), 'the rook falls').toEqual(['h8']);
  await says(page, sentence, fork);
  await page.clock.resume();
}

test('next to the reply it says what the opponent wins, at a halt and whenever it comes again', async ({
  page,
}) => {
  const game = `${before} e7e6 d2d3`;
  await page.clock.install();
  await replaceEngine(page, goodMoves([game], found), ...findingsFor(game, 'white'));
  const { board, play } = await beginGame(page, sensible, 'black', { halts: true });
  await play(before);
  await board.play('b8c6');
  await showsFork(page, board, page.locator('.why'));
  await button(page, 'Show solution').click();
  await button(page, 'Play on with it').click();
  await board.shows(after(game));
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();

  await page.getByRole('link', { name: 'Review' }).click();
  await skipRest(page);
  await expect(page.locator('.blunders').getByRole('button')).toHaveCount(1);
  await page.locator('.blunders').getByRole('button').click();
  await showsFork(page, board, page.locator('.blunders p'));

  await page.clock.fastForward(3 * DAY);
  await page.goto('./#practice/mistakes');
  await board.shows(after(before));
  await board.play('b8c6');
  await showsFork(page, board, page.locator('.why p'));
});

test('in the review, the board waits next to the reply until the reason is there', async ({
  page,
}) => {
  const { knows: all } = goodMoves([`${blunder} e1g1`], found);
  // The first look at every move comes at once. This is the one that has to be certain.
  const second = makeFen(playLine(INITIAL_FEN, blunder).last().position.toSetup());
  await replaceEngine(page, knows({ ...all, [second]: later(all[second] as string) }));
  // Nobody has stopped it, and the opponent has not seen the fork either.
  await openGame(page, playGame(begin('black'), `${blunder} e1g1`).resign());
  const board = new ScreenBoard(page);
  board.bottom = 'black';
  const reason = page.locator('.blunders p');
  await expect(page.locator('.blunders').getByRole('button')).toHaveCount(1);
  await page.locator('.blunders').getByRole('button').click();
  await stopAfterWrongMove(page);
  await board.watchUntil((seen) => seen.at(-1) === after(reply));
  await expect(reason).toHaveText('Checking the reason');
  await page.clock.runFor(3500);
  await board.shows(after(reply));
  await tellLater(page);
  await expect(reason).toHaveText(fork.en);
  expect(await drawings(page, board, 'red')).toEqual(['f7d8', 'f7h8']);
  // Now there is time to read it. Then the board goes on by itself.
  await page.clock.runFor(2500);
  await board.shows(after(reply));
  await board.watchUntil((seen) => seen.at(-1) === after(before));
  await expect(status(page)).toHaveText('This costs material\nThe better move', {
    useInnerText: true,
  });

  // Whoever finds the better move at once has not seen the reply. So it says that it was in the game.
  await page.clock.resume();
  await page.clock.fastForward(3 * DAY);
  await page.goto('./#practice/mistakes');
  await board.shows(after(before));
  await board.play('e7e6');
  await expect(status(page)).toHaveText('Solved');
  // The board goes back to show why, and then on again.
  const solved = after(`${before} e7e6`);
  await board.watchUntil((seen) => seen.includes(after(before)) && seen.at(-1) === solved);
  await button(page, 'Back').click();
  await says(page, page.locator('.why p'), forkInGame);
  expect(await board.drawings('red'), 'there is no reply on the board').toEqual([]);
});
