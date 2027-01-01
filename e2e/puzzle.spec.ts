import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Pack } from '../src/exercise/puzzle';
import enWhy from '../src/i18n/en/why';
import deWhy from '../src/i18n/de/why';
import { withPieces } from '../src/why/sentence';
import { ScreenBoard } from './support/board';
import { contrast } from './support/colours';
import { engineFiles } from './support/engine';
import { solvePuzzles, suggestsSomething } from './support/home';
import { speak } from './support/language';
import { packs } from './support/packs';
import { blockStorage } from './support/progress';
import { openPuzzle, reveal } from './support/puzzle';
import { isCalled } from './support/tabs';
import { everythingFits, largeLettersFit, nothingOutside } from './support/window';

/** The fork, move by move. The opponent has already made the first move. */
const fork = [
  '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1',
  '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1',
  '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2',
  '4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2',
] as const;

test('a puzzle solved right: the opponent moves and answers, then the solution is played', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  expect(await board.highlights('last-move')).toEqual(['a5', 'c6']);
  const status = page.getByRole('status');
  await expect(status).toHaveText('Find the best move for Black');

  await board.drag('f4', 'e2');
  await board.shows(fork[2]);
  await board.drag('e2', 'g3');
  expect(await board.drawings()).toEqual(['g3✓']);
  await expect(status).toHaveText('Solved');

  await board.shows(fork[0]);
  expect(await board.drawings()).toEqual(['f4e2']);
  await board.shows(fork[1]);
  await page.clock.runFor('01:00');
  await board.shows(fork[3]);
  expect(await board.drawings()).toEqual([]);
});

test('a puzzle solved wrong: the solution goes on from the position before the wrong move', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  await board.drag('f4', 'e2');
  await board.shows(fork[2]);
  await board.drag('e2', 'd4');
  // There is nothing to go forward to, so the board goes back all the same.
  await page.keyboard.press('ArrowRight');
  expect(await board.drawings()).toEqual(['d4✗']);
  await expect(page.getByRole('status')).toHaveText('Not solved');

  await board.shows(fork[2]);
  await expect(page.getByRole('status')).toHaveText('Find a better move');
  expect(await board.drawings()).toEqual([]);
  await reveal(page);
  expect(await board.drawings()).toEqual(['e2g3']);
  await board.shows(fork[3]);
  expect(await board.drawings()).toEqual([]);
  await expect(page.getByRole('status')).toHaveText('Solution: This wins material');
});

test('a mate that is not in the solution counts as well, and then comes the next puzzle', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'twoMates', 'fork');
  const status = page.getByRole('status');
  await expect(status).toHaveText('Find the best move for White');
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  await board.drag('e3', 'a3');
  expect(await board.drawings()).toEqual(['a3✓']);
  await expect(status).toHaveText('Solved');

  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(status).toHaveText('Find the best move for Black');
  board.bottom = 'black';
  await board.shows(fork[0]);
});

test('the opponent does not wait for a player who browses', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  await board.drag('f4', 'e2');
  expect(await board.drawings()).toEqual(['e2✓']);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight']) {
    await page.keyboard.press(key);
    await page.clock.runFor(300);
  }
  expect(await board.drawings()).toEqual([]);
  await board.shows(fork[2]);
});

test('afterwards the player can browse and draw', async ({ page }) => {
  const board = await openPuzzle(page, 'twoMates');
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  await board.drag('e3', 'c5');
  await expect(page.getByRole('status')).toHaveText('Solved');

  // Whoever does not want to wait goes back at once.
  await page.keyboard.press('ArrowLeft');
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  await board.click('b5', 'right');
  await board.drag('c7', 'c5', 'right');
  expect(await board.drawings()).toEqual(['b5', 'c7c5', 'e3c5']);

  await page.getByRole('button', { name: 'Forward' }).click();
  await board.shows('7r/1pR2pb1/pP1k4/P1QPp1p1/4P1q1/8/6Br/R5K1');
  expect(await board.drawings()).toEqual(['c5d6', 'd6']);

  // There is nothing to go forward to, so nothing may happen to the drawing either.
  await board.click('b5', 'right');
  await page.keyboard.press('ArrowRight');
  expect(await board.drawings()).toEqual(['b5', 'c5d6', 'd6']);
});

test('a drawing on the last move stays, and the board waits', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  await board.drag('f4', 'h5');
  await board.click('g1', 'right');
  await page.clock.runFor('01:00');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p5n/2P1p3/PP4QP/5PP1/3R1RK1');
  expect(await board.drawings()).toEqual(['g1', 'h5✗']);
});

test('a drawing on the solution stays, and the solution waits', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  await board.drag('f4', 'h5');
  await board.shows(fork[0]);
  await reveal(page);
  await board.click('g1', 'right');
  await page.clock.runFor('01:00');
  await board.shows(fork[0]);
  expect(await board.drawings()).toEqual(['f4e2', 'g1']);
});

test('puzzles that did not arrive can be fetched again', async ({ page }) => {
  await page.route(packs, (route) => route.abort());
  await page.goto('./#puzzle');
  await expect(page.getByRole('alert')).toHaveText('The puzzles could not be loaded');

  await page.unroute(packs);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('status')).toHaveText(/^Find the best move/);
  await expect(page.getByRole('alert')).toBeHidden();
});

test('the button for the next puzzle shows the focus, in the light and in the dark', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  await board.drag('f4', 'h5');
  const button = page.getByRole('button', { name: 'Next puzzle' });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await button.focus();
    // What lies to the left of the button
    const { x, y } = (await button.boundingBox())!;
    const ring = await contrast(page, { x: x - 6, y: y + 20, width: 6, height: 6 });
    expect.soft(ring, colorScheme).toBeGreaterThan(3);
  }
});

test('a double click on that button marks nothing in the next puzzle', async ({ page }) => {
  const board = await openPuzzle(page, 'fork', 'twoMates');
  await board.shows(fork[0]);
  await board.drag('f4', 'h5');
  await page.getByRole('button', { name: 'Next puzzle' }).dblclick();
  await expect(page.getByRole('status')).toHaveText('Find the best move for White');
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
});

test('the start page can be used before any puzzle or the engine is there, and asks for neither', async ({
  page,
}) => {
  let requests = 0;
  // None of them ever arrives.
  for (const files of [packs, engineFiles]) await page.route(files, () => void requests++);
  await page.goto('./#start');
  await suggestsSomething(page);
  await page.waitForLoadState('networkidle');
  expect(requests).toBe(0);
  await solvePuzzles(page);
  await isCalled(page, 'Single puzzle');
  await expect.poll(() => requests).toBeGreaterThan(0);
});

test('the start page leads to the puzzles that come with the app', async ({ page }) => {
  // Without chance the first one is that with the rating closest to 750.
  await page.addInitScript(() => (Math.random = () => 0));
  let requests = 0;
  page.on('request', (request) => packs.test(request.url()) && requests++);
  const board = new ScreenBoard(page);
  await page.goto('./#start');
  await solvePuzzles(page);

  const near = ['calculation-0000', 'endgame-0700', 'tactics-0700'].flatMap((name) => {
    const pack: Pack = JSON.parse(readFileSync(`content/puzzles/${name}.json`, 'utf8'));
    return pack.puzzles;
  });
  const distance = ({ rating }: { rating: number }) => Math.abs(rating - 750);
  const { fen, moves } = near.sort((a, b) => distance(a) - distance(b))[0]!;
  const position = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  board.bottom = position.turn === 'white' ? 'black' : 'white';
  for (const [i, move] of moves.split(' ').entries()) {
    if (i % 2 === 1) await board.play(move);
    position.play(parseUci(move)!);
    await board.shows(makeBoardFen(position.board));
  }
  await expect(page.getByRole('status')).toHaveText('Solved');
  // One pack of every area is enough to find it.
  expect(requests).toBe(3);
});

test('the steps are no wider than their five buttons', async ({ page }) => {
  await openPuzzle(page, 'fork');
  const flip = page.getByRole('button', { name: 'Flip board' });
  for (const [width, height] of [
    [360, 640],
    [500, 758],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const first = (await page.getByRole('button', { name: 'To the start' }).boundingBox())!;
      const last = (await flip.boundingBox())!;
      const all = (await flip.locator('..').boundingBox())!;
      expect(last.x + last.width - first.x).toBeLessThanOrEqual(5 * 44);
      expect(all.width).toBeLessThanOrEqual(last.x + last.width - first.x + 8);
    }).toPass({ timeout: 2_000 });
  }
});

test('a step that leads nowhere any more keeps the keyboard', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await back.press('Enter');
  await expect(back).toBeDisabled();
  await expect(back).toBeFocused();
  await page.keyboard.press('Enter');
  await board.shows('4r3/2p3k1/p2ppqpp/Np6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await expect(back).toBeFocused();
});

/** The longest that can stand there as a reason: all of these with the longest names. */
const longest = [enWhy, deWhy].map((t) => {
  const all = Object.values(t).map((text) => withPieces(text, ['knight', 'knight', 'knight'], t));
  return `${t.inGame}: ${all.sort((a, b) => b.length - a.length)[0]}`;
});

test('nothing moves, however long the reason is', async ({ page }) => {
  const board = await openPuzzle(page, 'fork');
  await board.shows(fork[0]);
  await board.drag('f4', 'h5');
  await expect(page.getByRole('status')).toHaveText('Find a better move');
  const things = page.locator('cg-board').or(page.getByRole('main').getByRole('button'));
  const say = (text: string) =>
    page.locator('p[aria-live]').evaluate((reason, text) => (reason.textContent = text), text);
  for (const [width, height] of [
    [360, 640],
    [480, 640],
    [496, 720],
    [500, 758],
    [590, 758],
    [800, 758],
    [800, 960],
    [1000, 668],
    [1280, 688],
    [1470, 891],
  ] as const) {
    await page.setViewportSize({ width, height });
    await say('');
    await expect(() => nothingOutside(page), `${width} x ${height}`).toPass({ timeout: 2_000 });
    const places = async () =>
      Promise.all((await things.all()).map((thing) => thing.boundingBox()));
    const before = await places();
    for (const text of longest) {
      await say(text);
      expect(await places(), `${width} x ${height}: ${text}`).toEqual(before);
    }
  }
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    // German has the longer words.
    test.use({ viewport, locale: 'de-DE' });

    test('everything fits, and nothing moves when the puzzle is over', async ({ page }) => {
      await page.goto('./#start');
      await fits(page, ['Beginnen Test', 'Quellen']);

      const board = await openPuzzle(page, 'fork');
      await board.shows(fork[0]);
      const status = page.getByRole('status');
      await expect(status).toHaveText('Finde den besten Zug für Schwarz');
      const flip = page.getByRole('button', { name: 'Brett drehen' });
      const before = await flip.boundingBox();

      await board.drag('f4', 'h5');
      await expect(status).toHaveText('Nicht gelöst');
      const choices = ['Dein Zug', 'Tipp', 'Lösung zeigen'];
      await fits(page, [
        'Zurück zu Üben',
        'Nächste Aufgabe',
        ...choices,
        'Zum Anfang',
        'Brett drehen',
      ]);
      expect(await flip.boundingBox()).toEqual(before);

      await reveal(page);
      await expect(status).toHaveText('Lösung: Das gewinnt Material');
      await everythingFits(page, '#puzzle');
      await largeLettersFit(page);
    });

    test('if a result cannot be kept, the player sees it, and nothing moves', async ({ page }) => {
      await page.addInitScript(blockStorage);
      const board = await openPuzzle(page, 'fork', 'twoMates');
      await board.shows(fork[0]);
      const places = async () => [
        await page.locator('cg-board').boundingBox(),
        await page.getByRole('button', { name: /Brett drehen|Flip board/ }).boundingBox(),
      ];
      const before = await places();
      const warns = async (text: string) => {
        const warning = page.getByRole('alert');
        await expect(warning).toHaveText(text);
        await expect(warning).toBeInViewport({ ratio: 1 });
        // Nothing has moved, and nobody had to scroll.
        expect(await places()).toEqual(before);
      };

      await board.drag('f4', 'h5');
      await warns('Nicht gespeichert');
      // Now there is more to say.
      await reveal(page);
      await expect(page.getByRole('status')).toHaveText('Lösung: Das gewinnt Material');
      await warns('Nicht gespeichert');
      await speak(page, 'English');
      await warns('Not saved');
      await page.getByRole('button', { name: 'Next puzzle' }).click();
      await expect(page.getByRole('status')).toHaveText('Find the best move for White');
      await warns('Not saved');
    });
  });
}

/** Checks that the board and these buttons and links are in view, and that nothing is outside. */
async function fits(page: Page, names: string[]): Promise<void> {
  const controls = names.map((name) =>
    page.getByRole('button', { name }).or(page.getByRole('link', { name })),
  );
  for (const element of [page.locator('cg-board'), ...controls]) {
    await expect(element).toBeInViewport({ ratio: 1 });
  }
  await nothingOutside(page);
}
