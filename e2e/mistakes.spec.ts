import { expect, test, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import { playedAt } from '../src/home/played.test-support';
import { toFile } from '../src/progress/file';
import { byId } from '../src/progress/storage.checks';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import { ScreenBoard } from './support/board';
import { blockEngine, replaceEngine } from './support/engine';
import {
  beginGame,
  bishopLost,
  findingsFor,
  goodMoves,
  sensible,
  stoppedGame,
} from './support/game';
import { fillStorage, forget, keep, readIn, save } from './support/progress';
import { answer, servePuzzles } from './support/round';
import { placesOf } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });
const title = (page: Page) => page.getByRole('heading', { level: 2 });
const repeat = (page: Page) => page.getByRole('link', { name: 'Your mistakes' });

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** This is where the player makes their blunder, with the bishop to a6. */
const before = 'e2e4 e7e5';

/**
 * What the real engine finds there, and after some of the moves. After the blunder it goes on until
 * nothing has been taken for a while, because the app is not certain of the bishop before that.
 */
const found: Record<string, WrittenFinding> = {
  [before]: { cp: 37, moves: 'g1f3 b8c6 d2d4 e5d4 f3d4 g8f6' },
  [`${before} f1a6`]: {
    cp: 601,
    moves: 'b8a6 b1c3 d7d6 d2d4 e5d4 d1d4 g8e7 g1f3 e7c6 d4d3',
  },
  [`${before} d1g4`]: { cp: 96, moves: 'b8c6 g4g3 f7f5 d2d4 e5d4 e4f5 d7d5 f1d3' },
  [`${before} f1c4`]: { cp: 1, moves: 'g8f6 d2d3 c7c6 g1f3 d7d5 c4b3' },
};

/** After this time in milliseconds, the player opens the list of what they can practise. */
async function later(page: Page, time: number): Promise<void> {
  await page.goto('./#start');
  await page.clock.fastForward(time);
  await page.goto('./#practice');
}

for (const { way, halts, moves } of [
  { way: 'played normally', halts: false, moves: `${before} f1a6 b8a6 g1f3 g8f6` },
  // Here the player finds something better at once.
  { way: 'that stopped there', halts: true, moves: `${before} f1c4 g8f6` },
]) {
  test(`a blunder from a game ${way} comes again after three days, until it is solved`, async ({
    page,
  }) => {
    // It is a whole game and two rounds, and GitHub takes up to three times as long as a Mac.
    test.slow();
    await page.clock.install();
    await replaceEngine(page, goodMoves([moves], found), ...findingsFor(moves, 'black'));
    const { board, play } = await beginGame(page, sensible, 'white', { halts });
    if (halts) {
      await play(before);
      await board.play('f1a6');
      await board.watchUntil(async () => /Find a better move/.test(await status(page).innerText()));
      await board.play('f1c4');
      await board.shows(after(moves));
    } else {
      await play(moves);
    }
    // As long as the game goes on, nobody says that there was a blunder.
    await button(page, 'Resign').click();
    await button(page, 'Yes, resign').click();
    await expect(status(page)).toHaveText('You have resigned');

    // From now on, nobody plays against the engine any more.
    await replaceEngine(page, goodMoves([], found));
    await page.goto('./#practice');
    await page.reload();
    const nothingDue = page.getByText(
      'Mistakes from rounds and games come again after three days.',
    );
    await expect(nothingDue).toBeVisible();
    await expect(repeat(page)).toBeHidden();

    await later(page, 3 * DAY);
    await expect(page.getByText('Due: 1')).toBeVisible();
    await repeat(page).click();
    await expect(page.getByRole('banner')).toContainText('1 of 1');
    const origin = `From your game against opponent ${sensible}, 3 days ago`;
    await expect(page.getByText(origin)).toBeVisible();
    await expect(status(page)).toHaveText('Find a better move');
    await board.shows(after(before));
    // In a game, this would be no blunder. But it is not good enough either.
    await board.play('d1g4');
    await expect(status(page)).toHaveText('Not solved');
    await button(page, 'Outcome').click();
    await expect(title(page)).toHaveText('0 of 1 solved');
    await page.reload();
    await expect(title(page)).toHaveText('0 of 1 solved');
    await expect(nothingDue).toBeVisible();

    await later(page, 3 * DAY);
    await expect(page.getByText('Due: 1')).toBeVisible();
    await repeat(page).click();
    await board.shows(after(before));
    // It is not the best move, but nearly as good.
    await board.play('f1c4');
    await expect(status(page)).toHaveText('Solved');
    // Then the board shows the best one, and the app says what was wrong in the game.
    await board.watchUntil((seen) => seen.includes(after(`${before} g1f3`)));
    await expect(status(page)).toHaveText('Solved');
    const taken = 'Your bishop gets taken on its new square.';
    await expect(page.getByText(`In the game: ${taken}`)).toBeVisible();
    // Whoever wants to see that has a look at it, and then the solution comes back.
    await button(page, 'Your move').click();
    await expect(status(page)).toHaveText('Your move in the game');
    await board.watchUntil((seen) => seen.at(-1) === after(`${before} f1a6 b8a6`));
    await expect(status(page)).toHaveText('This costs material');
    await expect(page.getByText(taken, { exact: true })).toBeVisible();
    await board.watchUntil(async () => (await status(page).innerText()) === 'Solved');
    await button(page, 'Outcome').click();
    await expect(title(page)).toHaveText('1 of 1 solved');

    await later(page, 3 * DAY);
    await expect(nothingDue).toBeVisible();
    await expect(repeat(page)).toBeHidden();
  });
}

test('a round begins with the blunder and goes on with the puzzle, and a file keeps all of it', async ({
  page,
}) => {
  // Without the engine: what the player has done in the game, the app knows already.
  await servePuzzles(page, { measured: 1, strategy: 0 });
  const occasion = { kind: 'mixed', round: 'before' } as const;
  const missed = playedAt(Date.now() - 5 * DAY, occasion, { tactics: [0, 1] }).map((result) => ({
    ...result,
    puzzle: { ...result.puzzle, id: 'measured-0' },
  }));
  await keep(page, missed, stoppedGame(4, bishopLost));

  await page.goto('./#practice/mistakes');
  await expect(page.getByRole('banner')).toContainText('1 of 2');
  await expect(page.getByText('From your game against opponent 3, 4 days ago')).toBeVisible();
  const board = new ScreenBoard(page);
  await board.shows(bishopLost.pieces);
  const storage = await page.evaluateHandle(fillStorage);
  await board.play('f1a6');
  await expect(status(page)).toHaveText('Not solved');
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  // Once there is room again, it is written after all.
  await storage.evaluate(({ makeRoom }) => makeRoom());
  await button(page, 'Next puzzle').click();
  await expect(page.getByRole('banner')).toContainText('2 of 2');
  await answer(page, () => true);
  await button(page, 'Outcome').click();
  await expect(title(page)).toHaveText('1 of 2 solved');

  await page.goto('./#progress');
  const { content } = await save(page);
  await forget(page);
  await page.reload();
  for (const told of ['New results: 2 New or continued games: 1', 'Nothing new in this file']) {
    await readIn(page, content);
    await expect(status(page)).toHaveText(told);
  }
  const [saved, again] = [content, (await save(page)).content].map((file) => {
    const { results, entries } = JSON.parse(file);
    return { results: results.sort(byId), entries: entries.sort(byId) };
  });
  expect(saved!.entries.map(({ kind }: { kind: string }) => kind)).toEqual(
    expect.arrayContaining(['halt', 'attempt']),
  );
  expect(again).toEqual(saved);
  // Neither of them is due: one was solved, and the other has to wait again.
  await page.goto('./#practice');
  await expect(repeat(page)).toBeHidden();
  await expect(page.getByText('come again after three days.')).toBeVisible();
});

test.describe('in German', () => {
  // It has the longer words.
  test.use({ locale: 'de-DE' });

  test('everything fits at a blunder, and nothing moves, even if the engine does not start', async ({
    page,
  }) => {
    // It looks at every step in many windows.
    test.slow();
    await blockEngine(page);
    await page.goto('./#progress');
    await readIn(page, toFile([], stoppedGame(340, bishopLost)));
    await expect(status(page)).toHaveText('Neue oder weitergespielte Partien: 1');
    await page.goto('./#practice/mistakes');
    // There is no longer way to say when that was.
    const origin = page.getByText('Aus deiner Partie gegen Gegner 3, vor 11 Monaten');
    await expect(origin).toBeVisible();
    const board = new ScreenBoard(page);
    await board.shows(bishopLost.pieces);
    const all = page.locator('cg-board, .steps button');
    const atBlunder = () => placesOf(page, '#practice/mistakes, a blunder', all);
    const places = await atBlunder();
    await board.play('d2d4');
    await expect(status(page)).toHaveText('Die Schach-Engine startet nicht');
    await board.shows(bishopLost.pieces);
    await expect(origin).toBeVisible();
    expect(await atBlunder()).toEqual(places);
    await button(page, 'Lösung zeigen').click();
    await expect(button(page, 'Auswertung')).toBeVisible();
    // The game has stopped there, so it knows why that was wrong.
    await expect(
      page.getByText('In der Partie: Dein Läufer wird auf dem neuen Feld geschlagen.'),
    ).toBeVisible();
    expect(await atBlunder()).toEqual(places);
  });
});
