import { expect, test, type Locator, type Page } from '@playwright/test';
import { playedAt } from '../src/home/played.test-support';
import { ScreenBoard, type Point } from './support/board';
import { contrast, contrastBetween } from './support/colours';
import { replaceEngine } from './support/engine';
import { progressAfter } from './support/profile';
import { keep } from './support/progress';
import { openPuzzle } from './support/puzzle';
import { bringGame, openGame, reviewedGame } from './support/review';
import { openOutcome } from './support/round';
import { arrow, tab } from './support/tabs';

// Whoever needs strong contrasts can tell Windows to replace the colours of all pages by a few of
// its own. Of the browsers in these tests, only Chromium can imitate that.
test.skip(({ browserName }) => browserName !== 'chromium');
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const player = progressAfter(12, { tactics: 1560, calculation: 1380, endgame: 1540 }, 281);

test('the board and the scales are pictures, so they stay as they are', async ({ page }) => {
  await keep(page, player);
  await page.goto('./#profile');
  await staysAsItIs(page, page.locator('.rank'));
  await staysAsItIs(page, page.getByRole('img', { name: 'Start' }));
  const board = await openPuzzle(page, 'fork');
  // The squares of the last move have a colour of their own.
  await expect.poll(() => board.highlights('last-move')).toEqual(['a5', 'c6']);
  // They have it before the knight is there. On its way, no two pictures are the same.
  await page.clock.runFor(1000);
  await staysAsItIs(page, page.locator('cg-container'));
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in the ${colorScheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme, forcedColors: 'active' });
    });

    test('what only its ground shows to be a button gets an edge', async ({ page }) => {
      await page.goto('./');
      await hasEdge(page, page.getByRole('button', { name: 'I play in a club' }));
      await page.goto('./#start');
      await hasEdge(page, page.getByRole('link', { name: 'Begin Placement test' }));
      await page.goto('./#progress');
      await hasEdge(page, page.getByRole('button', { name: 'Save as a file' }));
    });

    test('what does nothing at the moment is paler than what does', async ({ page }) => {
      const board = await openPuzzle(page, 'fork');
      await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
      await board.drag('f4', 'h5');
      const button = (name: string) => page.getByRole('button', { name });
      // The mouse stays there.
      await button('Hint').click();
      await expect(button('Hint')).toBeDisabled();
      const pale = await contrast(page, (await button('Hint').boundingBox())!);
      const strong = await contrast(page, (await button('Your move').boundingBox())!);
      expect(pale).toBeLessThan(strong);
    });

    test('small drawings can still be read, on the list and on the outcome', async ({ page }) => {
      const occasion = { kind: 'exercise', round: 'fork', exercise: 'doubleAttack' } as const;
      const practised = playedAt(Date.now() - 60_000, occasion, { tactics: [5, 10] });
      await keep(page, [...player, ...practised]);
      await page.goto('./#practice');
      // The boxes and the lines between their rows
      const { x, y } = (await page.getByRole('list').first().boundingBox())!;
      const edge = { x: Math.floor(x) - 4, y: Math.floor(y) + 20, width: 6, height: 2 };
      expect(await contrast(page, edge)).toBeGreaterThan(3);
      const squares = page.locator('.latest i');
      await expect(squares).toHaveCount(10);
      const [solved, missed] = await Promise.all(
        ['.solved', ':not(.solved)'].map((kind) =>
          middle(page.locator(`.latest i${kind}`).first()),
        ),
      );
      expect(await contrastBetween(page, solved!, missed!)).toBeGreaterThan(3);
      // The edge of one that was missed
      expect(
        await contrast(page, { x: missed!.x - 5, y: missed!.y, width: 5, height: 2 }),
      ).toBeGreaterThan(3);

      await openOutcome(page, { round: '12', count: 10 });
      const lines = page.locator('.line');
      await expect(lines).toHaveCount(4);
      expect(await contrast(page, (await lines.first().boundingBox())!)).toBeGreaterThan(3);
    });

    test('one can tell which tab the page belongs to, and where the way back is', async ({
      page,
    }) => {
      await page.goto('./#games');
      await hasEdge(page, arrow(page));
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 640 });
        const [current, other] = [tab(page, 'Play'), tab(page, 'Profile')];
        const grounds = await Promise.all([leftOf(current), leftOf(other)]);
        expect(await contrastBetween(page, ...grounds)).toBeGreaterThan(3);
        // The browser puts a ground of its own behind letters, and they have to stand out from that.
        const { x, y, width: wide, height } = (await current.locator('span').boundingBox())!;
        const inside = { x: x + 2, y: y + 2, width: wide - 4, height: height - 4 };
        expect(await contrast(page, inside)).toBeGreaterThan(4.5);
      }
    });

    test('before a game, one can tell what is chosen', async ({ page }) => {
      await page.goto('./#play');
      const opponents = page.getByRole('group', { name: 'Opponent' }).getByRole('button');
      await hasEdge(page, page.getByRole('group', { name: 'Opponent' }));
      // Further in than `leftOf`, because their corners are round
      const inside = async (button: Locator) => {
        const { x, y } = await leftOf(button);
        return { x: x + 6, y };
      };
      const [chosen, other] = await Promise.all([opponents.first(), opponents.last()].map(inside));
      expect(await contrastBetween(page, chosen!, other!)).toBeGreaterThan(3);
      const { x, y, width, height } = (await opponents.first().boundingBox())!;
      const middle = { x: x + width / 2 - 8, y: y + height / 2 - 8, width: 16, height: 16 };
      expect(await contrast(page, middle)).toBeGreaterThan(3);
    });

    test('on the analysis board, one can tell which move is on it', async ({ page }) => {
      await page.goto('./#sources');
      const found = [
        'score cp 35 nodes 1 pv e2e4 e7e5',
        'score cp 20 nodes 1 pv d2d4 d7d5',
        'score cp 20 nodes 1 pv g1f3 d7d5',
      ];
      await replaceEngine(page, found, found);
      await page.goto('./#analysis');
      const best = page.getByRole('list', { name: 'Best moves' }).getByRole('button');
      await expect(best).toHaveCount(3);
      await hasEdge(page, best.last());
      await best.first().click();
      const grounds = (buttons: Locator) =>
        Promise.all([buttons.first(), buttons.last()].map((button) => leftOf(button)));
      const [shown, other] = await grounds(best);
      expect(await contrastBetween(page, shown!, other!)).toBeGreaterThan(3);
      // The browser puts a ground of its own behind letters. They have to stand out from that, so
      // what is around it must not count.
      const { x, y, width, height } = (await best.first().getByText('+0.4').boundingBox())!;
      const inside = { x: x + 3, y: y + 3, width: width - 6, height: height - 6 };
      expect(await contrast(page, inside)).toBeGreaterThan(3);

      await best.first().click();
      await new ScreenBoard(page).play('e2e4 e7e5');
      const moves = page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button');
      await expect(moves).toHaveCount(2);
      const [before, current] = await grounds(moves);
      expect(await contrastBetween(page, before!, current!)).toBeGreaterThan(3);
    });

    test('in a game on the analysis board, one can tell own moves, and how to get rid of them', async ({
      page,
    }) => {
      await page.goto('./#sources');
      await replaceEngine(page);
      await bringGame(page, reviewedGame('white'));
      await page.goto('./#analysis/game/one/1');
      await new ScreenBoard(page).play('e7e5');
      await hasEdge(page, page.getByRole('button', { name: 'Back to the game' }));
      // The move on the board stands out anyway.
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      const list = page.getByRole('list', { name: 'Moves', exact: true }).getByRole('listitem');
      await expect(list).toHaveCount(2);
      const below = async (entry: Locator) => {
        const { x, y, width, height } = (await entry.boundingBox())!;
        return contrast(page, { x, y: y + height - 6, width: Math.floor(width), height: 10 });
      };
      expect(await below(list.last())).toBeGreaterThan(3);
    });

    test('in a review, there is a curve, and one can tell which blunder is shown', async ({
      page,
    }) => {
      // High enough for the whole list
      await page.setViewportSize({ width: 360, height: 1200 });
      await openGame(page, reviewedGame('white'));
      const curve = page.getByRole('img', { name: 'Your winning chances' });
      expect(await contrast(page, (await curve.boundingBox())!)).toBeGreaterThan(3);
      const blunders = page.locator('.blunders').getByRole('button');
      await blunders.first().click();
      // On a phone, there is no mouse on it either.
      await page.mouse.move(0, 0);
      await hasEdge(page, blunders.last());
      const [shown, other] = await Promise.all([blunders.first(), blunders.last()].map(leftOf));
      expect(await contrastBetween(page, shown!, other!)).toBeGreaterThan(3);
    });

    test('while setting up a position, one can tell what is chosen', async ({ page }) => {
      await page.goto('./#sources');
      await replaceEngine(page);
      await page.goto('./#analysis');
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      await button('Set up position …').click();
      await hasEdge(page, button('Starting position'));
      const pieces = page.getByRole('group', { name: 'Black' }).getByRole('button');
      for (const [one, other] of [
        [button('Delete'), button('Starting position')],
        [pieces.first(), pieces.last()],
      ] as const) {
        await one.click();
        // On a phone, there is no mouse on it either.
        await page.mouse.move(0, 0);
        const [chosen, idle] = await Promise.all([leftOf(one), leftOf(other)]);
        expect(await contrastBetween(page, chosen, idle)).toBeGreaterThan(3);
      }
    });
  });
}

/** Checks that a part of the page looks the same with the colours of the system. */
async function staysAsItIs(page: Page, part: Locator): Promise<void> {
  await part.scrollIntoViewIfNeeded();
  const box = (await part.boundingBox())!;
  // Pixels at the edge may show something of the page as well, and so do round corners.
  const corner = 6;
  const [left, top] = [Math.ceil(box.x) + corner, Math.ceil(box.y)];
  const [right, bottom] = [box.x + box.width - corner, box.y + box.height].map(Math.floor);
  const clip = { x: left, y: top, width: right! - left, height: bottom! - top };
  await page.emulateMedia({ forcedColors: 'none' });
  const before = await page.screenshot({ clip });
  await page.emulateMedia({ forcedColors: 'active' });
  expect((await page.screenshot({ clip })).equals(before)).toBe(true);
}

/** Checks that something ends in a line, or that its ground is another one than that of the page. */
async function hasEdge(page: Page, element: Locator): Promise<void> {
  const { x, y, height } = (await element.boundingBox())!;
  // From the outside to the inside, where there is no text yet
  const side = { x: Math.floor(x) - 3, y: Math.floor(y + height / 2), width: 8, height: 2 };
  expect(await contrast(page, side)).toBeGreaterThan(3);
}

/** A spot inside of a button, before its text begins. */
async function leftOf(button: Locator): Promise<Point> {
  const { x, y, height } = (await button.boundingBox())!;
  return { x: Math.ceil(x) + 1, y: Math.floor(y + height / 2) };
}

/** The spot in the middle of something small. */
async function middle(element: Locator): Promise<Point> {
  const { x, y, width, height } = (await element.boundingBox())!;
  return { x: x + width / 2 - 1, y: y + height / 2 - 1 };
}
