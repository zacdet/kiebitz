import { expect, test, type Page } from '@playwright/test';
import { exercises } from '../src/practice/exercises';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { skipDemo } from './support/demo';
import { bishopLost, stoppedGame } from './support/game';
import { blockStorage, keep, keepStorageBusy, readIn } from './support/progress';
import { reveal } from './support/puzzle';
import { answer, currentPuzzle, isStrategy, play, servePuzzles } from './support/round';
import { everythingFits, largeLettersFit, nothingOutside, placesOnPage } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

test('whoever picks an exercise and solves three puzzles finds that on the list, also after a restart', async ({
  page,
}) => {
  await servePuzzles(page);
  await page.goto('./#start');
  await page.getByRole('link', { name: 'Practise' }).click();
  await shows(page, 'Fork and discovered attack');
  await page.getByRole('link', { name: 'Fork and discovered attack' }).click();
  await skipDemo(page);
  const header = page.getByRole('banner');
  for (const place of [1, 2, 3]) {
    await expect(header).toContainText(`${place} of 10`);
    await expect(page.getByText('Tactics: Fork and discovered attack')).toBeVisible();
    await answer(page, () => place !== 2);
    await page.getByRole('button', { name: 'Next puzzle' }).click();
  }
  await expect(header).toContainText('4 of 10');

  // Whoever has enough just leaves.
  await page.getByRole('link', { name: 'Practise' }).click();
  await shows(page, 'Fork and discovered attack', '2 solved, last tried today', '2 of 3');
  await shows(page, 'Pin and skewer');
  await page.reload();
  await shows(page, 'Fork and discovered attack', '2 solved, last tried today', '2 of 3');
  await shows(page, 'Pin and skewer');
});

test('a round has ten puzzles, and what came of it is still there after a restart', async ({
  page,
}) => {
  // Ten puzzles take a while.
  test.slow();
  await servePuzzles(page);
  await page.goto('./#practice/noHint');
  await skipDemo(page);
  const played: string[] = [];
  for (let place = 1; place <= 10; place++) {
    await expect(page.getByRole('banner')).toContainText(`${place} of 10`);
    played.push(await answer(page, () => place > 4));
    await page.getByRole('button', { name: place < 10 ? 'Next puzzle' : 'Outcome' }).click();
  }
  expect(new Set(played).size, 'no puzzle comes twice').toBe(10);
  expect(played.filter(isStrategy)).toEqual([]);

  const title = page.getByRole('heading', { level: 2 });
  const standing = page.getByText('Calculation: Hard positions without a hint').locator('..');
  for (const restart of [false, true]) {
    if (restart) await page.reload();
    await expect(title).toHaveText('6 of 10 solved');
    await expect(standing).toHaveText(
      'Calculation: Hard positions without a hint 6 solved, last tried today 6 of 10',
    );
  }

  await page.getByRole('button', { name: 'Another round' }).click();
  await expect(page.getByRole('banner')).toContainText('1 of 10');
  expect(played).not.toContain(await answer(page, () => true));
  await page.getByRole('link', { name: 'Practise' }).click();
  await shows(page, 'Hard positions without a hint', '7 solved, last tried today', '7 of 11');
});

test('what was missed comes again after three days, until it is solved', async ({ page }) => {
  test.slow();
  await servePuzzles(page, { measured: 2, strategy: 0 });
  await page.goto('./#mixed');
  await play(page, [false, false]);

  const nothingDue = page.getByText('Mistakes from rounds and games come again after three days.');
  const repeat = page.getByRole('link', { name: 'Repeat' });
  await page.goto('./#practice');
  await expect(nothingDue).toBeVisible();
  await expect(repeat).toBeHidden();
  await later(page, 3 * DAY - 2 * MINUTE);
  await expect(nothingDue).toBeVisible();
  await later(page, 2 * MINUTE);
  await expect(page.getByText('Due: 2')).toBeVisible();

  await repeat.click();
  await expect(page.getByRole('banner')).toContainText('1 of 2');
  await expect(page.getByText('Your mistakes')).toBeVisible();
  await play(page, [true, false]);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 2 solved');
  // One of them is done with. The other has to wait again.
  await expect(nothingDue).toBeVisible();
  await expect(page.getByRole('button', { name: 'Another round' })).toBeHidden();
  await page.getByRole('link', { name: 'All exercises' }).click();
  await expect(nothingDue).toBeVisible();

  await later(page, 3 * DAY);
  await expect(page.getByText('Due: 1')).toBeVisible();
  await repeat.click();
  await play(page, [true]);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
  await page.getByRole('link', { name: 'All exercises' }).click();
  await later(page, 3 * DAY);
  await expect(nothingDue).toBeVisible();
  // Not an exercise, so no exercise has a standing now.
  await expect(page.getByText(/ of \d/)).toHaveCount(0);

  // Whoever comes back to its address finds nothing to do.
  await page.goto('./#practice/mistakes');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Your mistakes');
  await expect(nothingDue).toBeVisible();
});

test('the list does not wait for the games, and nothing moves when it knows what is due', async ({
  page,
}) => {
  await keep(page, [], stoppedGame(4, bishopLost));
  const storage = await page.evaluateHandle(keepStorageBusy, 'freibauer.games');
  await page.goto('./#practice');
  await shows(page, 'Fork and discovered attack');
  const parts = page.locator('h3, li a');
  // The heading leaves some room to the button that comes up beside it, but it stays where it is.
  const cornersOf = async () =>
    (await placesOnPage(page, parts)).map((places) => places.map((place) => [place?.x, place?.y]));
  const corners = await cornersOf();
  await expect(page.getByText('come again after three days')).toBeHidden();
  await storage.evaluate(({ release }) => release());
  await expect(page.getByText('Due: 1')).toBeVisible();
  expect(await cornersOf()).toEqual(corners);
});

test('after a puzzle, an exercise names its own theme, and the repetition the one that says most', async ({
  page,
}) => {
  await servePuzzles(page, { measured: 0, strategy: 1 });
  await page.goto('./#practice/kingSafety');
  await skipDemo(page);
  await expect(page.getByText('Strategy: King safety')).toBeVisible();
  await answer(page, () => false);
  await reveal(page);
  await expect(page.getByText('Theme: King safety')).toBeVisible();
  await page.getByRole('button', { name: 'Outcome' }).click();
  await later(page, 3 * DAY);
  await page.getByRole('link', { name: 'Repeat' }).click();
  await answer(page, () => true);
  await expect(page.getByText('Theme: Gaining space')).toBeVisible();
});

test('puzzles that only a newer version of the app knows are left out, and the player is told', async ({
  page,
}) => {
  await servePuzzles(page);
  await page.goto('./#progress');
  await readIn(page, toFile(missed('measured-0', 'newer-1', 'newer-2')));
  await expect(page.getByRole('status')).toHaveText('New results: 3');
  await page.goto('./#practice/mistakes');
  await expect(page.getByRole('banner')).toContainText('1 of 1');
  await play(page, [true]);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('1 of 1 solved');
  // The others are due as well, but there is no board to show them on.
  await expect(page.getByText('Due: 2')).toBeVisible();
  await page.getByRole('button', { name: 'Another round' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Your mistakes');
  await expect(
    page.getByText('Only a newer version of Freibauer knows these puzzles.'),
  ).toBeVisible();
});

test('every exercise has an address of its own, and from an unknown one the player gets to choose', async ({
  page,
}) => {
  await servePuzzles(page);
  await page.goto('./#practice/noHint');
  await skipDemo(page);
  await play(page, [true]);
  await expect(page.getByRole('banner')).toContainText('2 of 10');
  await page.goto('./#practice/doubleAttack');
  await skipDemo(page);
  await expect(page.getByText('Tactics: Fork and discovered attack')).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('1 of 10');
  // Whatever comes after the first slash is one name.
  for (const unknown of ['unknown', 'doubleAttack/unknown']) {
    await page.goto(`./#practice/${unknown}`);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Practise');
  }
});

test('only an exercise leads back to all of them, and any other page to the start', async ({
  page,
}) => {
  const up = page.getByRole('banner').getByRole('link');
  await page.goto('./#practice/noHint');
  await expect(up).toHaveText('Practise');
  await page.goto('./#sources/noHint');
  await expect(up).toHaveText('Freibauer');
});

test('works without a place to keep results, and says so', async ({ page }) => {
  await page.addInitScript(blockStorage);
  // Two of them are forks.
  await servePuzzles(page, { measured: 4, strategy: 0 });
  const notSaved = page.getByRole('alert').getByText('Not saved');
  const title = page.getByRole('heading', { level: 2 });
  await page.goto('./#practice/doubleAttack');
  await skipDemo(page);
  await answer(page, () => true);
  await page.getByRole('link', { name: 'Practise' }).click();
  await shows(page, 'Fork and discovered attack', '1 solved, last tried today', '1 of 1');
  await expect(notSaved).toBeVisible();

  // As long as the app stays open, everything counts.
  await page.getByRole('link', { name: 'Fork and discovered attack' }).click();
  await play(page, [false, true]);
  await expect(title).toHaveText('1 of 2 solved');
  await expect(page.getByText('2 solved, last tried today 2 of 3')).toBeVisible();
  await expect(notSaved).toBeVisible();
  await later(page, 3 * DAY);
  await page.getByRole('link', { name: 'Repeat' }).click();
  await play(page, [false]);
  await expect(title).toHaveText('0 of 1 solved');
  await expect(notSaved).toBeVisible();
});

for (const [rating, hint] of [
  [undefined, []],
  [1100, ['These puzzles are still hard for you.']],
  [1500, []],
  [1900, ['These puzzles are easy for you.']],
] as const) {
  test(`what the list says about strategy with a rating of ${rating ?? 'nothing yet'}`, async ({
    page,
  }) => {
    if (rating) {
      await page.goto('./#progress');
      await readIn(page, toFile(about(rating)));
      await expect(page.getByRole('status')).toHaveText('New results: 40');
    }
    await page.goto('./#practice');
    // It is open to everyone, whatever it says.
    await expect(page.getByRole('link', { name: 'King safety' })).toBeVisible();
    await expect(page.getByText(/^These puzzles are/)).toHaveText(hint);
  });
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    // German has the longer words.
    test.use({ viewport, locale: 'de-DE' });

    test('everything fits, and nothing moves when the puzzle is over', async ({ page }) => {
      await servePuzzles(page);
      await page.goto('./#practice/noHint');
      await skipDemo(page);
      const about = page.getByText('Rechnen: Schwere Stellungen ohne Hinweis');
      await expect(about).toBeInViewport({ ratio: 1 });
      await nothingOutside(page);
      const flip = page.getByRole('button', { name: 'Brett drehen' });
      const before = await flip.boundingBox();
      await answer(page, () => true);
      await expect(page.getByRole('button', { name: 'Nächste Aufgabe' })).toBeInViewport();
      await expect(about).toBeHidden();
      expect(await flip.boundingBox()).toEqual(before);
      await nothingOutside(page);

      // The list is longer than any window, but not wider.
      await page.getByRole('link', { name: 'Üben' }).click();
      await expect(page.getByText('1 gelöst, zuletzt heute')).toBeVisible();
      expect(await tooWide(page)).toBe(0);
    });
  });
}

test.describe('in German', () => {
  // It has the longer words.
  test.use({ locale: 'de-DE' });

  test('everything fits from the demo of an exercise to the outcome, in any window and with large letters', async ({
    page,
  }) => {
    const fits = async () => {
      await everythingFits(page);
      await largeLettersFit(page);
    };
    await servePuzzles(page, { measured: 1, strategy: 0 });
    await page.goto('./#practice/noHint');
    await expect(page.getByRole('status')).toBeVisible();
    await fits();
    await skipDemo(page);
    await currentPuzzle(page);
    await fits();
    await answer(page, () => false);
    await reveal(page);
    await expect(page.getByText('Dein Turm gibt Schach, nichts hilft dagegen.')).toBeVisible();
    await fits();
    await page.getByRole('button', { name: 'Auswertung' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('0 von 1 gelöst');
    await fits();
  });
});

test('the list fits on a narrow screen, even with many results, long ago', async ({ page }) => {
  const time = Date.now() - 340 * DAY;
  const many = exercises.flatMap(({ key }) => {
    const occasion = { kind: 'exercise', round: key, exercise: key } as const;
    // The first one was missed, so there are mistakes to repeat as well.
    return Array.from({ length: 101 }, (_, i): Result => {
      return { ...result(time, `${key} ${i}`, 1400, i > 0), ...occasion };
    });
  });
  await page.goto('./#progress');
  await readIn(page, toFile(many));
  await expect(page.getByRole('status')).toHaveText(`New results: ${many.length}`);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#practice');
  await expect(page.getByText('100 solved, last tried 11 months ago')).toHaveCount(
    exercises.length,
  );
  await expect(page.getByRole('link', { name: 'Repeat' })).toBeVisible();
  expect(await tooWide(page)).toBe(0);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  expect(await tooWide(page)).toBe(0);
  await largeLettersFit(page);
});

/** Checks everything the list says about an exercise. */
async function shows(page: Page, name: string, ...standing: string[]): Promise<void> {
  await expect(page.getByRole('link', { name })).toHaveText([name, ...standing].join(' '));
}

/** By how many pixels the page is wider than the window. */
const tooWide = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

/** After this time in milliseconds, the player opens the list again. */
async function later(page: Page, time: number): Promise<void> {
  await page.goto('./#start');
  await page.clock.fastForward(time);
  await page.goto('./#practice');
}

/** Results that lead to about this rating: one half of puzzles that are this hard was solved. */
const about = (rating: number): Result[] =>
  Array.from({ length: 40 }, (_, i) => result(i, `${i}`, rating, i % 2 === 0));

/** Results of puzzles that were missed long ago. */
const missed = (...ids: string[]): Result[] => ids.map((id, i) => result(i, id, 1400, false));

const result = (time: number, id: string, rating: number, solved: boolean): Result => ({
  version: 1,
  id: `${rating} ${id}`,
  device: 'test',
  time,
  kind: 'test',
  round: 'the test',
  puzzle: { id, rating, deviation: 80, area: 'tactics' },
  solved,
  duration: 5000,
});
