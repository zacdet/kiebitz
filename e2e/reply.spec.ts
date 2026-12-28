import { expect, test, type Page } from '@playwright/test';
import { cases, showsWhatFollows } from './support/cases';
import { engineFiles, replaceEngine } from './support/engine';
import { inOrder, servePacks } from './support/packs';
import { afterKnight, openPuzzle, reveal, stopAfterWrongMove } from './support/puzzle';

/** The fork, and what happens if the knight goes to the edge instead. */
const beforeKnight = '4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1';
const knightOnEdge = '4r3/2p3k1/p1Nppqpp/1p5n/2P1p3/PP4QP/5PP1/3R1RK1';
const replied = '4r3/2p3k1/p1Nppqpp/1p5n/2P1p1Q1/PP5P/5PP1/3R1RK1';
const goesOn = '4r3/2p3k1/p1Nppqpp/7n/2p1p1Q1/PP5P/5PP1/3R1RK1';
const ends = '4r3/2p3k1/p1Nppqpp/7n/2P1p1Q1/P6P/5PP1/3R1RK1';

test('after a wrong move the board shows the reply and what the move costs, and then the player searches on', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  await replaceEngine(page, ...afterKnight);
  const status = page.getByRole('status');
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  expect(await board.drawings()).toEqual(['h5✗']);
  await expect(status).toHaveText('Not solved');

  // First comes the arrow. Nothing is said about the reply before it is on the board.
  await expect(page.getByText('The opponent’s reply')).toBeVisible();
  await board.shows(knightOnEdge);
  expect(await board.drawings()).toEqual(['g3g4']);
  expect(await board.drawings('red'), 'the opponent moves').toEqual(['g3g4']);
  await expect(status).toHaveText('Not solved');

  await board.shows(replied);
  await expect(status).toHaveText('Just a missed chance');
  await expect(page.getByText('How it can go on')).toBeVisible();
  expect(await board.drawings()).toEqual(['b5c4']);
  expect(await board.drawings('blue'), 'the player moves').toEqual(['b5c4']);
  await page.clock.runFor(3000);
  await board.shows(goesOn);

  // Then the board goes back, and it is up to the player.
  await page.clock.runFor(2400);
  await board.shows(beforeKnight);
  expect(await board.drawings()).toEqual([]);
  await expect(status).toHaveText('Find a better move');
  await page.clock.runFor('01:00');
  await board.shows(beforeKnight);
  expect(await board.drawings()).toEqual([]);
  await expect(status).toHaveText('Find a better move');

  // Whoever asks for the solution gets it from the better move on, with the reason.
  await reveal(page);
  await expect(status).toHaveText('Solution: This wins material');
  await expect(page.getByText('Fork: Your knight attacks the king and the queen.')).toBeVisible();
  expect(await board.drawings()).toEqual(['e2g1', 'e2g3', 'f4e2', 'g3']);
});

test('if the reason is not certain in time, the app says so and leaves it at that', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork');
  const told = await replaceEngine(page, ...afterKnight.slice(0, 2));
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await expect(page.getByRole('status')).toHaveText('Just a missed chance');
  await expect.poll(told).toContain('go nodes 2000000');
  expect(await told()).not.toContain('stop');

  // It goes on while the player searches, and the solution waits for it, but not for ever.
  await page.clock.runFor('01:00');
  await board.shows(beforeKnight);
  expect(await told()).not.toContain('stop');
  await reveal(page);
  await expect(page.getByRole('status')).toHaveText('The solution is on its way');
  await page.clock.runFor(5000);
  await expect(page.getByRole('status')).toHaveText('Solution: This wins material');
  await expect(page.getByText('Reason not certain')).toBeVisible();
  expect(await board.drawings()).toEqual(['f4e2']);
  await expect.poll(told).toContain('stop');
});

for (const [way, goOn, next] of [
  ['button', (page: Page) => page.getByRole('button', { name: 'Forward' }).click(), knightOnEdge],
  ['key', (page: Page) => page.keyboard.press('ArrowDown'), ends],
] as const) {
  test(`at the end of the reply the ${way} leads back to where the player searches on`, async ({
    page,
  }) => {
    const board = await openPuzzle(page, 'fork');
    await replaceEngine(page, ...afterKnight);
    await board.shows(beforeKnight);
    await board.drag('f4', 'h5');
    await stopAfterWrongMove(page);
    await expect(page.getByText('The opponent’s reply')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.clock.resume();
    await board.shows(ends);
    await page.clock.runFor(5000);
    await board.shows(ends);
    for (const name of ['Forward', 'To the end']) {
      await expect(page.getByRole('button', { name })).toBeEnabled();
    }

    await goOn(page);
    await board.shows(beforeKnight);
    await expect(page.getByRole('status')).toHaveText('Find a better move');
    expect(await board.drawings()).toEqual([]);
    // From there it leads to the wrong move and the reply once more, and never to the solution.
    await goOn(page);
    await page.clock.runFor(5000);
    await board.shows(next);
    // Whoever has asked for the solution goes through that step by step as well.
    await reveal(page);
    await page.keyboard.press('ArrowRight');
    await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByText('Fork: Your knight attacks the king and the queen.')).toBeVisible();
    expect(await board.drawings()).toEqual(['e2g1', 'e2g3', 'f4e2', 'g3']);
    await page.clock.runFor(5000);
    await board.shows(beforeKnight);
  });
}

test('if the engine takes too long, the player searches on without a reply', async ({ page }) => {
  const board = await openPuzzle(page, 'fork', 'endgame', 'twoMates');
  const told = await replaceEngine(page);
  const status = page.getByRole('status');
  const next = page.getByRole('button', { name: 'Next puzzle' });
  await board.shows(beforeKnight);
  await board.drag('f4', 'h5');
  await expect.poll(told).toContain('go nodes 1000000');
  await goesBackAfterFiveSeconds(page);

  // Perhaps the engine had to be loaded. So the next time it is worth the wait again.
  await next.click();
  board.bottom = 'white';
  await board.shows('7k/1R6/5N2/p7/1p2P3/2p2K2/3q4/8');
  await board.drag('b7', 'b8');
  await goesBackAfterFiveSeconds(page);

  // But whoever has waited in vain even then does not have to wait any more.
  await next.click();
  await board.shows('7r/1pR2pb1/pP1k4/P2Pp1p1/4P1q1/4Q3/6Br/R5K1');
  await board.drag('e3', 'e2');
  await stopAfterWrongMove(page);
  await page.clock.runFor(100);
  await expect(status).toHaveText('Find a better move');
  await reveal(page);
  await page.clock.runFor(100);
  await expect(status).toHaveText('Solution: Mate');
});

/** Until then, the reply may still come. */
async function goesBackAfterFiveSeconds(page: Page): Promise<void> {
  const status = page.getByRole('status');
  await stopAfterWrongMove(page);
  await page.clock.runFor(3000);
  await expect(status).toHaveText('Not solved');
  await page.clock.runFor(2000);
  await expect(status).toHaveText('Find a better move');
  await page.clock.resume();
}

for (const [part, files] of [
  ['the engine', engineFiles],
  ['the larger part of the engine', /\/stockfish-[^/]*\.wasm$/],
] as const) {
  test(`if ${part} cannot be loaded, nobody waits for it`, async ({ page }) => {
    const board = await openPuzzle(page, 'fork');
    await page.unroute(engineFiles);
    await page.route(files, (route) => route.abort());
    await board.shows(beforeKnight);
    await board.drag('f4', 'h5');
    // Whatever comes from then on has not waited any longer for the engine.
    await stopAfterWrongMove(page);
    await expect(page.getByRole('status')).toHaveText('Find a better move');
    await reveal(page);
    await expect(page.getByRole('status')).toHaveText('Solution: This wins material');
  });
}

test('the engine starts with the first wrong move, and stops when the player goes on', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'fork', 'endgame', 'twoMates');
  const told = await replaceEngine(page);
  let requests = 0;
  page.on('request', (request) => engineFiles.test(request.url()) && requests++);
  const next = page.getByRole('button', { name: 'Next puzzle' });
  await board.shows(beforeKnight);
  await board.drag('f4', 'e2');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPPK/3R1R2');
  expect(page.workers()).toEqual([]);
  expect(requests).toBe(0);

  await board.drag('e2', 'd4');
  await expect.poll(told).toContain('go nodes 1000000');
  expect(page.workers()).toHaveLength(1);
  expect(await told()).not.toContain('stop');
  await next.click();
  await expect.poll(told).toContain('stop');

  // It stays, so that it does not have to start again for the next one.
  board.bottom = 'white';
  await board.shows('7k/1R6/5N2/p7/1p2P3/2p2K2/3q4/8');
  await board.drag('b7', 'b8');
  const searches = async () => (await told()).filter((command) => command.startsWith('go'));
  await expect.poll(searches).toHaveLength(2);
  expect(page.workers()).toHaveLength(1);
});

// The engine takes a while to start, so each of these tests plays several of them. But they stay so
// short that slow computers keep up.
const GROUPS = 8;
const groups = Array.from({ length: GROUPS }, (_, group) =>
  cases.filter((_, i) => i % GROUPS === group),
);

for (const group of groups) {
  test(`the real engine finds the reply to ${group.map(({ puzzle }) => puzzle.id).join(', ')}`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await servePacks(page, () => inOrder(group.map(({ puzzle }) => puzzle)));
    await page.clock.install();
    await page.goto('./#puzzle');
    for (const example of group) {
      await test.step(example.puzzle.id, async () => {
        const shown = await showsWhatFollows(page, example);
        // It does not stop where a queen is missing that comes back soon.
        if (example.puzzle.id === 'jATUl') expect(shown).toBe(8);
        await page.clock.resume();
        await page.getByRole('button', { name: 'Next puzzle' }).click();
      });
    }
  });
}
