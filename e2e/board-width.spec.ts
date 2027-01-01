import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { named, pathOf } from '../src/image/screenshots.test-support';
import { bestMoves, hand, isRead } from './support/analysis';
import { replaceEngine } from './support/engine';
import { beginGame, sensible } from './support/game';
import { suggestsSomething } from './support/home';
import { manyGames } from './support/openings';
import { oldLook } from './support/old-look';
import { keep, readUnfinishedGame } from './support/progress';
import { openGame, reviewedGame } from './support/review';
import { forTheTest, openFirstPuzzle, servePuzzles } from './support/round';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/** In these windows, the board is measured. So much of each of them belongs to the page. */
const windows = [
  [360, 608],
  [480, 640],
  [496, 720],
  [500, 758],
  [590, 758],
  [800, 758],
  [800, 960],
  [1000, 668],
  [1280, 688],
  [1470, 891],
] as const;

/**
 * How wide the board was in each of them before the app got its tabs, in pixels. This is what GitHub
 * has found then, so nobody changes any of these numbers any more. The places are called as in
 * `e2e/support/old-look.ts`.
 */
const before = {
  // In alphabetical order, so that two branches rarely change neighbouring lines.
  '#analysis': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#analysis, a picture': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#analysis, setting up': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#games/…, a game': [320, 320, 400, 432, 432, 432, 640, 592, 616, 768],
  '#games/…, a review': [320, 320, 400, 432, 432, 432, 640, 592, 616, 768],
  '#play, a game': [328, 360, 440, 472, 472, 472, 680, 592, 616, 768],
  '#practice/…, a demo': [344, 440, 480, 480, 568, 576, 768, 464, 488, 712],
  '#profile/…, an opening': [320, 320, 400, 432, 432, 432, 640, 592, 616, 768],
  '#puzzle': [344, 440, 480, 480, 568, 576, 768, 464, 488, 712],
  '#start': [320, 336, 416, 456, 504, 520, 728, 432, 456, 656],
  '#test, a puzzle': [344, 400, 480, 480, 528, 528, 736, 424, 448, 664],
} satisfies Record<string, number[]>;

type Place = keyof typeof before;

/**
 * The same for every place that has its new look by now, so that nobody makes the board there smaller
 * again. Whoever gives a page its new look takes the numbers from what GitHub finds, where this test
 * prints them.
 */
const since: Partial<Record<Place, number[]>> = {
  '#analysis': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#analysis, a picture': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#analysis, setting up': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#games/…, a game': [344, 456, 480, 480, 568, 648, 768, 592, 616, 768],
  '#games/…, a review': [328, 360, 440, 472, 472, 472, 680, 592, 616, 768],
  '#play, a game': [328, 360, 440, 472, 568, 584, 768, 592, 616, 768],
  '#practice/…, a demo': [344, 440, 480, 480, 568, 584, 768, 592, 616, 768],
  '#profile/…, an opening': [328, 360, 440, 464, 472, 472, 680, 592, 616, 768],
  '#puzzle': [344, 440, 480, 480, 568, 584, 768, 592, 616, 768],
  '#start': [320, 352, 432, 472, 568, 584, 768, 592, 616, 768],
  '#test, a puzzle': [344, 400, 480, 480, 544, 544, 752, 560, 576, 768],
};

/** How a player gets to each of these places. */
const ways: Record<Place, (page: Page) => Promise<unknown>> = {
  '#analysis': openAnalysis,
  '#analysis, a picture': async (page) => {
    await openAnalysis(page);
    await hand(page, 'paste', readFileSync(pathOf(named('first/light-1'))));
    await isRead(page);
  },
  '#analysis, setting up': async (page) => {
    await openAnalysis(page);
    await page.getByRole('button', { name: 'Set up position' }).click();
  },
  '#games/…, a game': async (page) => {
    await readUnfinishedGame(page);
    await page.goto('./#games/g2');
  },
  '#games/…, a review': (page) => openGame(page, reviewedGame('white')),
  '#play, a game': async (page) => {
    await replaceEngine(page, bestMoves);
    await beginGame(page, sensible, 'white', { halts: true });
  },
  '#practice/…, a demo': async (page) => {
    await servePuzzles(page);
    await page.goto('./#practice/noHint');
  },
  '#profile/…, an opening': async (page) => {
    await keep(page, [], manyGames);
    await page.goto('./#profile/white/Blumenfeld%20Countergambit%20Accepted');
  },
  '#puzzle': async (page) => {
    await servePuzzles(page);
    await openFirstPuzzle(page, '#puzzle');
  },
  // How much room the board has there depends on what stands below it. For a new player, that is the
  // least: nobody reminds them of anything.
  '#start': async (page) => {
    await page.goto('./#start');
    await suggestsSomething(page);
  },
  '#test, a puzzle': async (page) => {
    await servePuzzles(page, forTheTest);
    await openFirstPuzzle(page, '#test');
  },
};

async function openAnalysis(page: Page) {
  await replaceEngine(page, bestMoves);
  await page.goto('./#analysis');
}

/** How wide the board is in a window of this size, once that stays the same. */
async function widthIn(page: Page, width: number, height: number): Promise<number> {
  await page.setViewportSize({ width, height });
  return page.evaluate(
    async ([width, height]) => {
      await document.fonts.ready;
      let [found, frames] = [0, 0];
      while (frames < 5) {
        await new Promise(requestAnimationFrame);
        // The page gets to know its new size a little later than the test.
        const isThere = innerWidth === width && innerHeight === height;
        const now = document.querySelector('cg-board')!.getBoundingClientRect().width;
        frames = isThere && now === found ? frames + 1 : 0;
        found = now;
      }
      return found;
    },
    [width, height],
  );
}

for (const place of Object.keys(before) as Place[]) {
  test(`the board is never narrower than before: ${place}`, async ({ page, browserName }) => {
    await ways[place](page);
    await expect(page.locator('cg-board')).toBeVisible();
    const widths: number[] = [];
    for (const [width, height] of windows) widths.push(await widthIn(page, width, height));
    // Whoever gives a page its new look puts this line into the pull request.
    console.log(`| ${place} (${browserName}) | ${widths.join(' | ')} |`);
    const isOld = oldLook.has(place);
    expect(isOld, 'its numbers are there as soon as it has its new look').toBe(!since[place]);
    const tooNarrow = windows.flatMap(([width, height], i) => {
      // As long as a page has its old look, the tabs at the bottom may take some room from its board.
      if (isOld && width < 560) return [];
      const least = Math.max(before[place][i]!, since[place]?.[i] ?? 0);
      return widths[i]! < least ? [`${width} x ${height}: ${widths[i]} instead of ${least}`] : [];
    });
    expect(tooNarrow).toEqual([]);
  });
}
