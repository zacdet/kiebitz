import { expect, test, type Locator, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import type { ScreenBoard } from './support/board';
import { replaceEngine } from './support/engine';
import { beginGame, findingsFor, goodMoves, sensible } from './support/game';
import { stopAfterWrongMove } from './support/puzzle';
import { skipRest } from './support/review';
import { says } from './support/why';

// Wherever the board shows the opponent’s reply to a blunder, the app says why it could come to that.

// This is where a sentence has the least room.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const DAY = 24 * 60 * 60_000;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

interface Blunder {
  name: string;
  /** The game up to the blunder, which is the next move, and to the reply. */
  before: string;
  move: string;
  reply: string;
  /** How the game goes on with the best move. */
  better: string;
  /** What the real engine finds before the blunder and after it. */
  found: [before: WrittenFinding, after: WrittenFinding];
  en: string;
  de: string;
}

const blunders: Blunder[] = [
  {
    // White opens the way to their king, and then moves the pawn that still protects g3.
    name: 'what the mate comes from',
    before: 'f2f3 e7e5',
    move: 'h2h3',
    reply: 'd8h4',
    better: 'e2e3 d7d5',
    found: [
      { cp: -65, moves: 'e2e3 d7d5 d2d4 b8c6' },
      { mate: 2, moves: 'd8h4 g2g3 h4g3' },
    ],
    en: 'Before, your pawn held off the mate.',
    de: 'Dein Bauer hielt vorher das Matt auf.',
  },
  {
    name: 'that the knight has stood in front of the queen',
    before: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4',
    move: 'f3h4',
    reply: 'g4d1',
    better: 'd4e5 d6e5',
    found: [
      { cp: 60, moves: 'd4e5 d6e5 d1d8 e8d8 f3e5 g4e6' },
      { cp: 800, moves: 'g4d1 e1d1 d8h4 d4e5 d6e5 b1c3 b8c6 c1e3 g8f6 f2f3' },
    ],
    en: 'Your queen falls because your knight no longer shields it.',
    de: 'Deine Dame fällt, weil dein Springer nicht mehr davor steht.',
  },
  {
    name: 'that the pawn was already under threat',
    before: 'e2e4 g8f6',
    move: 'a2a3',
    reply: 'f6e4',
    better: 'e4e5 f6d5',
    found: [
      { cp: 70, moves: 'e4e5 f6d5 d2d4 d7d6 g1f3 c8g4' },
      { cp: 260, moves: 'f6e4 d2d3 e4f6 g1f3 d7d5 b1c3' },
    ],
    en: 'That was already a threat: Your pawn falls.',
    de: 'Das drohte schon vorher: Dein Bauer fällt.',
  },
];

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** After the blunder comes the reply, with the sentence next to it, and nothing drawn on the board. */
async function saysWhy(
  page: Page,
  board: ScreenBoard,
  sentence: Locator,
  { before, move, reply, en, de }: Blunder,
): Promise<void> {
  // The clock only goes on step by step, so that nothing is over before it is seen.
  await stopAfterWrongMove(page);
  await board.watchUntil((seen) => seen.at(-1) === after(`${before} ${move} ${reply}`));
  await says(page, sentence, { en, de });
  expect(await board.drawingsAtStop('red')).toEqual([]);
  await page.clock.resume();
}

for (const blunder of blunders) {
  const { name, before, move, better, found } = blunder;

  test(`next to the reply it says ${name}, at a halt and whenever it comes again`, async ({
    page,
  }) => {
    const game = `${before} ${better}`;
    const known = { [before]: found[0], [`${before} ${move}`]: found[1] };
    await page.clock.install();
    await replaceEngine(page, goodMoves([game], known), ...findingsFor(game, 'black'));
    const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
    await play(before);
    await board.play(move);
    await saysWhy(page, board, page.locator('.why'), blunder);
    await button(page, 'Show solution').click();
    await button(page, 'Play on with it').click();
    await board.shows(after(game));
    await button(page, 'Resign').click();
    await button(page, 'Yes, resign').click();

    await page.getByRole('link', { name: 'Review' }).click();
    await skipRest(page);
    await expect(page.locator('.blunders').getByRole('button')).toHaveCount(1);
    await page.locator('.blunders').getByRole('button').click();
    await saysWhy(page, board, page.locator('.blunders p'), blunder);

    await page.clock.fastForward(3 * DAY);
    await page.goto('./#practice/mistakes');
    await board.shows(after(before));
    await board.play(move);
    await saysWhy(page, board, page.locator('p[aria-live]'), blunder);
  });
}
