import { expect, test, type Page } from '@playwright/test';
import { makeFen } from 'chessops/fen';
import { NODES } from '../src/engine/engine';
import { opponents } from '../src/game/opponents';
import { knownMovesOf } from '../src/game/test-games.test-support';
import { gameUpTo } from '../src/why/cases.test-support';
import type { Answer, BestMoves, Search } from './pages/engine';
import { cases } from './support/cases';

const search = (page: Page, fen: string, nodes: number) =>
  page.evaluate(([fen, nodes]) => (window as unknown as { search: Search }).search(fen, nodes), [
    fen,
    nodes,
  ] as const);

const bestThree = (page: Page, fen: string, nodes: number) =>
  page.evaluate(
    ([fen, nodes]) => (window as unknown as { bestMoves: BestMoves }).bestMoves(fen, 3, nodes),
    [fen, nodes] as const,
  );

test('the same position gets the same reply every time, and the same as on any computer', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const [one, other] = [cases[4]!, cases[30]!];
  const fen = makeFen(gameUpTo(one).position.toSetup());
  const between = makeFen(gameUpTo(other).position.toSetup());
  for (let run = 0; run < 10; run++) {
    // Half of them on a page that starts the engine anew
    if (run % 5 === 0) await page.goto('./e2e/pages/engine.html');
    // What it finds there must not matter, and neither that it looks for several moves.
    expect(await bestThree(page, between, 20_000)).toHaveLength(3);
    expect(await search(page, fen, NODES), `run ${run + 1}`).toEqual(one.after);
  }
});

test('every opponent plays the same as in the test games', async ({ page }) => {
  // The strongest one takes its time.
  test.slow();
  await page.goto('./e2e/pages/engine.html');
  for (const [i] of opponents.entries()) {
    const some = knownMovesOf(i + 1, 3);
    expect(some).toHaveLength(3);
    for (const known of some) {
      const { uci } = await page.evaluate(
        (known) => (window as unknown as { answer: Answer }).answer(known),
        known,
      );
      expect(uci, `opponent ${i + 1} after ${known.before}`).toBe(known.uci);
    }
  }
});
