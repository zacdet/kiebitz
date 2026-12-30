import { expect, test, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import { demos } from '../content/demos';
import { Playback } from '../src/exercise/demo';
import type { ExerciseKey } from '../src/practice/exercises';
import { playedAt } from '../src/home/played.test-support';
import type { KeptEntry } from '../src/game/entry';
import type { Result } from '../src/progress/result';
import { ScreenBoard, START } from './support/board';
import { skipDemo } from './support/demo';
import { bishopLost, blunderAgain, countedGames, stoppedGame } from './support/game';
import {
  goodStart,
  missedAgain,
  missedAt,
  openHome,
  otherLinks,
  suggests,
  threeRounds,
} from './support/home';
import { packs } from './support/packs';
import { blockStorage, lastingStorage } from './support/progress';
import { answer, servePuzzles } from './support/round';
import { tab, textOn } from './support/tabs';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Any evening, and that is when the player opens the app. */
const NOW = Date.UTC(2026, 0, 10, 18);

const firstTest = ['Placement test', '20 puzzles show you where you stand.'] as const;
const mixedRound = ['Mixed round', 'After practice, a mixed round shows where you stand.'] as const;

/** The test, and after that an exercise. */
const practised: Result[] = [
  ...playedAt(
    NOW - HOUR,
    { kind: 'test', round: 'test' },
    { tactics: [4, 7], calculation: [4, 7], endgame: [3, 6] },
  ),
  ...playedAt(
    NOW - HOUR / 2,
    { kind: 'exercise', round: 'exercise', exercise: 'punish' },
    { tactics: [6, 10] },
  ),
];

for (const {
  name,
  results,
  games,
  suggestion,
  puzzles,
  title,
  isNew,
  asks = /^Find the best move/,
} of [
  {
    name: 'after an exercise',
    results: practised,
    suggestion: mixedRound,
    puzzles: 10,
  },
  {
    name: 'with a weakness',
    results: playedAt(
      NOW - HOUR,
      { kind: 'mixed', round: 'mixed' },
      { tactics: [16, 24], calculation: [14, 24], endgame: [4, 24] },
      // Too much for strategy, or it would be the turn of that.
      2000,
    ),
    suggestion: ['Endgame: Pawns', 'Endgame is your weakness.'],
    puzzles: 10,
    title: 'Endgame: Pawns',
    // The player has never done this exercise, so its demo comes first.
    isNew: true,
  },
  {
    name: 'with mistakes that are due',
    // Neither of these are enough without the other. The blunder comes first.
    results: missedAt(NOW - 4 * DAY).slice(0, 4),
    games: stoppedGame(4, bishopLost, NOW),
    suggestion: ['Your mistakes', '5 of your mistakes are due again.'],
    puzzles: 5,
    title: 'From your game against opponent 3, 4 days ago',
    asks: 'Find a better move',
  },
  {
    name: 'with nothing but a blunder in the round after the game was suggested',
    results: threeRounds(NOW),
    games: blunderAgain(NOW - HOUR / 2),
    suggestion: mixedRound,
    puzzles: 10,
  },
] as const) {
  test(`${name}, the start page names exactly one round and says why, and its button starts it`, async ({
    page,
  }) => {
    // Without a reminder, which has a link as well
    await lastingStorage(page, true);
    await page.clock.install({ time: NOW });
    await openHome(page, [...results], games);
    const [round, why] = suggestion;
    const button = await suggests(page, round, why);
    // Everything else is one click away.
    await expect(page.getByRole('main').getByRole('link')).toHaveText(['Begin', ...otherLinks]);

    await button.click();
    if (isNew) await skipDemo(page);
    await expect(page.getByRole('banner')).toContainText(`1 of ${puzzles}`);
    if (title) await expect(textOn(page, title, { exact: true })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(asks);
  });
}

for (const { name, results = [], games, suggestion, does = 'Begin', address, exercise } of [
  { name: 'the test', suggestion: firstTest, address: '#test' },
  {
    name: 'the rest of the test',
    results: playedAt(NOW - HOUR, { kind: 'test', round: 'test' }, { tactics: [2, 5] }),
    suggestion: ['Placement test', '15 more puzzles, and you know where you stand.'],
    does: 'Continue',
    address: '#test',
  },
  { name: 'a mixed round', results: practised, suggestion: mixedRound, address: '#mixed' },
  {
    name: 'mistakes',
    results: missedAt(NOW - 4 * DAY),
    suggestion: missedAgain,
    address: '#practice/mistakes',
  },
  {
    name: 'a game',
    results: threeRounds(NOW),
    suggestion: [
      'Game against opponent 4',
      'After three rounds, a game is due: opponent 4 suits you.',
    ],
    address: '#play',
  },
  {
    name: 'the rest of a game',
    results: threeRounds(NOW),
    // The last entry of a game says how it has ended.
    games: countedGames(NOW - 9 * HOUR, [2, false]).slice(0, -2),
    suggestion: ['Game against opponent 2', 'Your game against opponent 2 is not over yet.'],
    does: 'Continue',
    address: '#play',
  },
  {
    name: 'an exercise',
    results: playedAt(NOW - HOUR, { kind: 'mixed', round: 'mixed' }, { tactics: [6, 10] }),
    suggestion: goodStart,
    address: '#practice/punish',
    exercise: 'punish',
  },
] satisfies {
  name: string;
  results?: Result[];
  games?: KeptEntry[];
  suggestion: readonly [string, string];
  does?: 'Begin' | 'Continue';
  address: string;
  exercise?: ExerciseKey;
}[]) {
  test(`the start page shows ${name} on its board, and a click leads there just as Enter does`, async ({
    page,
  }) => {
    await lastingStorage(page, true);
    await page.clock.setFixedTime(NOW);
    // Nobody can read in a file without anything in it.
    if (results.length > 0) await openHome(page, results, games);
    else await page.goto('./#start');
    const isThere = async () => {
      const button = await suggests(page, suggestion[0], suggestion[1], does);
      await expect(page.locator('[data-main]')).toHaveCount(1);
      return button;
    };
    await isThere();
    // An exercise begins with an example. Everything else has the pieces where every game begins.
    const picture = exercise && Playback.of(demos[exercise]);
    const board = new ScreenBoard(page);
    await board.shows(picture ? makeBoardFen(picture.line.position.board) : START);
    expect(await board.drawings()).toHaveLength(picture?.marks.length ?? 0);

    const isOn = async () => {
      await expect(page.locator('#why')).toBeHidden();
      expect(new URL(page.url()).hash).toBe(address);
    };
    // Whoever has just clicked on the tab has not chosen it for Enter.
    await page.keyboard.press('Enter');
    await isOn();
    await tab(page, 'Start').click();
    await (await isThere()).click();
    await isOn();
    await page.goto('./#start');
    await page.reload();
    await isThere();
    await page.keyboard.press('Enter');
    await isOn();
    // With the keyboard, the tab itself is what is chosen.
    await tab(page, 'Start').press('Enter');
    await isThere();
    await expect(tab(page, 'Start')).toBeFocused();
    await page.keyboard.press('Enter');
    // Long enough for any other page
    await page.waitForTimeout(200);
    await isThere();
  });
}

test('from every outcome, the player goes on with what is next', async ({ page }) => {
  // Its theme is a fork, so it belongs to this exercise.
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#practice/doubleAttack');
  await skipDemo(page);
  const playTheOnlyPuzzle = async () => {
    await answer(page, () => true);
    await page.getByRole('button', { name: 'Outcome' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
    await page.getByRole('link', { name: 'Continue' }).click();
  };
  await playTheOnlyPuzzle();
  await (await suggests(page, ...mixedRound)).click();
  await playTheOnlyPuzzle();
  await suggests(page, ...goodStart);
});

test('what was played in another window counts as soon as the player comes back', async ({
  page,
  context,
}) => {
  await page.goto('./#start');
  await suggests(page, ...firstTest);
  await openHome(await context.newPage(), practised);
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await suggests(page, ...mixedRound);
});

test('without a place to keep results, there is a suggestion as well', async ({ page }) => {
  await page.addInitScript(blockStorage);
  await servePuzzles(page, { measured: 1, strategy: 0 });
  await page.goto('./#start');
  await suggests(page, ...firstTest);
  await page.goto('./#mixed');
  await answer(page, () => true);
  await tab(page, 'Start').click();
  await suggests(page, ...goodStart);
  // Nobody can save in a file what was not kept, so this is no time to remind the player of that.
  await expect(page.getByRole('alert')).toHaveText('Not saved');
  await expect(page.getByText('Your browser may delete your progress.')).toBeHidden();
});

test.describe('if the mistakes that are due', () => {
  /** Opens the start page at a time that only goes on when the test says so. */
  const openLater = async (page: Page, results: Result[]) => {
    await lastingStorage(page, true);
    await page.clock.install({ time: NOW - HOUR });
    await page.clock.pauseAt(NOW);
    await openHome(page, results);
  };
  const missed = missedAt(NOW - 4 * DAY);

  test('take more than two seconds to arrive, the next suggestion comes', async ({ page }) => {
    let requests = 0;
    // The server never answers.
    await page.route(packs, () => void requests++);
    await openLater(page, missed);
    await expect.poll(() => requests).toBeGreaterThan(0);
    await page.clock.runFor(1999);
    await expect(page.getByRole('main').getByRole('link')).toHaveText(otherLinks);
    await page.clock.runFor(1);
    await suggests(page, ...goodStart);
  });

  test('cannot be loaded, the next suggestion comes at once', async ({ page }) => {
    await page.route(packs, (route) => route.abort());
    await openLater(page, missed);
    await suggests(page, ...goodStart);
  });

  test('are only known to a newer version of the app, the next suggestion comes', async ({
    page,
  }) => {
    const newer = missed.map((result, i) => {
      return { ...result, puzzle: { ...result.puzzle, id: `newer-${i}` } };
    });
    await openLater(page, newer);
    await suggests(page, ...goodStart);
  });
});
