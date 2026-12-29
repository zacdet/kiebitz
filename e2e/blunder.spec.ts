import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Case, GoodCase } from '../src/blunder/cases.test-support';
import type { Examine, Judge } from './pages/engine';

const cases = JSON.parse(readFileSync('src/blunder/cases.json', 'utf8')) as Case[];
const goodCases = JSON.parse(readFileSync('src/blunder/good-cases.json', 'utf8')) as GoodCase[];

// `pnpm test` looks at all of them, with what the engine has found once. Here the real one looks
// again. That takes it a second or two for a blunder, and hardly any time for the others.
const groups: Record<string, Case['about'][]> = {
  'sees a blunder': ['allowsMate', 'stalemate', 'losesPiece', 'missesWin', 'endgame'],
  'takes no other move for one': ['decided', 'onlyMove', 'nearlyAsGood', 'trade', 'drawnAnyway'],
};

for (const [title, kinds] of Object.entries(groups)) {
  test(`the real engine ${title}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('./e2e/pages/engine.html');
    for (const kind of kinds) {
      const one = cases.find(({ about }) => about === kind)!;
      await test.step(`${one.game}: ${kind}`, async () => {
        const examined = await page.evaluate(
          (one) => (window as unknown as { examine: Examine }).examine(one),
          one,
        );
        // It finds the very same as on the computer that has filled in the cases.
        expect(examined).toEqual({ isBlunder: one.isBlunder, look: one.looks.at(-1) });
      });
    }
  });
}

test('the real engine tells a move that is good enough from one that is not', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./e2e/pages/engine.html');
  // Every other one is good enough.
  for (const one of goodCases.slice(0, 3)) {
    await test.step(`${one.game}: ${one.isGood ? 'good enough' : 'not good enough'}`, async () => {
      const judged = await page.evaluate(
        (one) => (window as unknown as { judge: Judge }).judge(one),
        one,
      );
      expect(judged).toEqual({ isGood: one.isGood, look: one.look });
    });
  }
});
