import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { makeFen } from 'chessops/fen';
import { NODES } from '../src/engine/engine';
import { wrongMove, type Case } from '../src/why/cases.test-support';
import type { Search } from './pages/engine';

const cases: Case[] = JSON.parse(readFileSync('src/why/cases.json', 'utf8'));

const search = (page: Page, fen: string, nodes: number) =>
  page.evaluate(([fen, nodes]) => (window as unknown as { search: Search }).search(fen, nodes), [
    fen,
    nodes,
  ] as const);

test('the same position gets the same reply every time, and the same as on any computer', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const [one, other] = [cases[4]!, cases[30]!];
  const fen = makeFen(wrongMove(one).position.toSetup());
  const between = makeFen(wrongMove(other).position.toSetup());
  for (let run = 0; run < 10; run++) {
    // Half of them on a page that starts the engine anew
    if (run % 5 === 0) await page.goto('./e2e/pages/engine.html');
    // What it finds there must not matter.
    await search(page, between, 20_000);
    expect(await search(page, fen, NODES), `run ${run + 1}`).toEqual(one.reply);
  }
});
