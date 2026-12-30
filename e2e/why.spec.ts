import { expect, test, type Locator } from '@playwright/test';
import deAftermath from '../src/i18n/de/aftermath';
import deExercise from '../src/i18n/de/exercise';
import deWhy from '../src/i18n/de/why';
import enAftermath from '../src/i18n/en/aftermath';
import enExercise from '../src/i18n/en/exercise';
import enWhy from '../src/i18n/en/why';
import type { Motif } from '../src/why/motifs';
import type { Reason } from '../src/why/reason';
import { sentence } from '../src/why/sentence';
import { cases, openCase } from './support/cases';
import { replaceEngine } from './support/engine';
import { afterKnight, openPuzzle, reveal, stopAfterWrongMove } from './support/puzzle';

test('the solution stops where the board shows why it works', async ({ page }) => {
  const board = await openPuzzle(page, 'fork', 'twoMates');
  const status = page.getByRole('status');
  const reason = page.getByText('Fork: Your knight attacks the enemy king and queen.');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await board.drag('f4', 'h5');
  await expect(status).toHaveText('Not solved');
  await expect(status).toHaveText('Find a better move');
  await reveal(page);
  await expect(status).toHaveText('Solution: This wins material');
  await expect(page.getByText('Reason not certain')).toBeVisible();
  await expect(reason).toBeHidden();

  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4QP/4nPP1/3R1RK1');
  // By now it would have gone on from any other position.
  await page.clock.runFor(1300);
  expect(await board.drawings()).toEqual(['e2g1', 'e2g3', 'g3']);
  await expect(reason).toBeVisible();

  await page.clock.runFor('01:00');
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1p3/PP4nP/5PPK/3R1R2');
  expect(await board.drawings()).toEqual([]);
  await expect(reason).toBeVisible();

  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(reason).toBeHidden();
});

test('what the board cannot prove only has a name', async ({ page }) => {
  const board = await openPuzzle(page, 'deflection');
  const status = page.getByRole('status');
  await board.shows('8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/r4B2');
  await board.drag('a1', 'f1');
  await board.shows('8/5ppk/5n1p/3P4/4P3/3q1PP1/2R3KP/5Q2');
  await board.drag('d3', 'c2');
  await expect(status).toHaveText('Solved');

  for (const [pieces, arrow] of [
    ['8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/r4B2', 'a1f1'],
    ['8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/5r2', 'f2f1'],
    ['8/5ppk/5n1p/3P4/4P3/3q1PP1/2R3KP/5Q2', 'd3c2'],
  ] as const) {
    await board.shows(pieces);
    expect(await board.drawings()).toEqual([arrow]);
  }
  await expect(status).toHaveText('This wins material');
  await expect(page.getByText('Theme: Deflection')).toBeVisible();
});

test('that the opponent gives mate stands next to the reply, but not next to the better move', async ({
  page,
}) => {
  const board = await openPuzzle(page, 'laterPin');
  await replaceEngine(page, 'score mate 2 nodes 1 pv g1h2 h4g4 a6c8');
  const mate = page.getByText('After your move, the opponent gives mate.');
  const pin = page.getByText('Pin: The enemy queen cannot leave, its king stands behind it.');
  const beforeMove = '3r4/p1p2k2/b1p2pRQ/1p6/1P2N3/5BK1/P1P4P/3r2q1';
  await board.shows(beforeMove);
  await board.drag('g3', 'h4');
  // From now on the clock only goes on step by step, so that nothing is over before it is seen.
  await stopAfterWrongMove(page);
  await expect(page.getByText('The opponent’s reply')).toBeVisible();

  await expect(mate).toBeHidden();

  const replied = '3r4/p1p2k2/b1p2pRQ/1p6/1P2N2K/5B2/P1P4q/3r4';
  await board.watchUntil((seen) => seen.at(-1) === replied);
  await expect(mate).toBeVisible();
  await board.watchUntil((seen) => seen.at(-1) === beforeMove);
  await expect(page.getByRole('status')).toHaveText('Find a better move');
  await expect(mate).toBeHidden();

  // It stands there once more where the solution begins.
  await reveal(page);
  await board.shows(beforeMove);
  await expect(mate).toBeVisible();
  const betterMove = '3r4/p1p2k2/b1p2pRQ/1p6/1P2NK2/5B2/P1P4P/3r2q1';
  await board.watchUntil((seen) => seen.at(-1) === betterMove);
  await expect(mate).toBeHidden();
  await board.watchUntil(() => pin.isVisible());
});

for (const [id, says] of [
  ['YWNb6', 'That mate was already a threat.'],
  ['y1WjB', 'That was already a threat: Your queen falls.'],
  ['XbyX1', 'Your queen gets taken on its new square.'],
] as const) {
  test(`next to the reply it says: ${says}`, async ({ page }) => {
    const example = cases.find(({ puzzle }) => puzzle.id === id)!;
    const board = await openCase(page, example);
    const sentence = page.locator('p[aria-live]');
    await board.play(example.wrong);
    await stopAfterWrongMove(page);
    await expect(sentence).toHaveText(enAftermath.reply);

    const better = example.puzzle.moves.split(' ')[example.ply]!.slice(0, 4);
    const read: string[] = [];
    const readOn = async () => read.push((await sentence.textContent())!.trim());
    await board.watchUntil(async () => {
      await readOn();
      const drawn = await board.drawingsAtStop();
      expect(drawn, 'that would give the solution away').not.toContain(better);
      return (await page.getByRole('status').textContent()) === 'Find a better move';
    });
    await readOn();
    // Nothing else comes in between, and once it is there, it stays until the board goes back.
    const order = read.filter((text, i) => text !== read[i - 1]);
    if (order[1] === enExercise.checksReason) order.splice(1, 1);
    expect(order).toEqual([enAftermath.reply, says, '']);
    // Three seconds at the reply alone
    const halfSeconds = read.filter((text) => text === says).length;
    expect(halfSeconds).toBeGreaterThanOrEqual(6);
  });
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 720 },
  // So low that the page is as narrow as on a phone.
  { width: 1280, height: 500 },
]) {
  test.describe(`on a screen of ${viewport.width} x ${viewport.height} pixels`, () => {
    test.use({ viewport, locale: 'de-DE' });

    test('nothing moves when there is something to say', async ({ page }) => {
      const board = await openPuzzle(page, 'fork');
      await replaceEngine(page, ...afterKnight);
      await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
      const flip = page.getByRole('button', { name: 'Brett drehen' });
      const next = page.getByRole('button', { name: 'Nächste Aufgabe' });
      const before = [await board.box(), await flip.boundingBox()];

      await board.drag('f4', 'h5');
      await expect(page.getByRole('status')).toHaveText('Nicht gelöst');
      const button = await next.boundingBox();
      expect([await board.box(), await flip.boundingBox()]).toEqual(before);

      const says = async (message: string, reason: string) => {
        await expect(page.getByText(reason)).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('status')).toHaveText(message);
        expect(await next.boundingBox()).toEqual(button);
        expect([await board.box(), await flip.boundingBox()]).toEqual(before);
      };
      await says('Nicht gelöst', 'Antwort des Gegners');
      await says('Nur eine Chance verpasst', 'So kann es weitergehen');
      await page.clock.runFor(5000);
      await expect(page.getByRole('status')).toHaveText('Finde einen besseren Zug');
      expect(await next.boundingBox()).toEqual(button);
      expect([await board.box(), await flip.boundingBox()]).toEqual(before);
      // Where the window is too low for this button, the mouse would scroll to it.
      await page.getByRole('button', { name: 'Lösung zeigen' }).dispatchEvent('click');
      const solution = 'Lösung: Das gewinnt Material';
      await says(solution, 'Gabel: Dein Springer greift König und Dame an.');
      await page.clock.runFor(3000);
      await says(solution, 'Gabel: Dein Springer greift König und Dame des Gegners an.');
    });
  });
}

for (const { locale, exercise, aftermath, why } of [
  { locale: 'de-DE', exercise: deExercise, aftermath: deAftermath, why: deWhy },
  { locale: 'en-GB', exercise: enExercise, aftermath: enAftermath, why: enWhy },
]) {
  test.describe(`in a browser that speaks ${locale}`, () => {
    test.use({ locale });

    test('nothing the app says after a puzzle needs more than two lines', async ({ page }) => {
      const board = await openPuzzle(page, 'fork');
      await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
      await board.drag('f4', 'h5');
      const { failed, solution, mate, newQueen, material, advantage, equality } = exercise;
      const { findBetter, found, comes, checksReason } = exercise;
      // What only stands there when a blunder from a game has come again
      const { checking, noEngine, blunder } = exercise;
      const status = page.getByRole('status');
      await expect(status).toHaveText(failed);
      await expect(status).toHaveText(findBetter);
      await reveal(page);
      await expect(status).toHaveText(`${solution}: ${material}`);

      const all = [mate, newQueen, material, advantage, equality];
      const gains = all.map((gain) => `${solution}: ${gain}`);
      // The sign in front of it is not there any more.
      const { reply, continuation, ...costs } = aftermath;
      const losses = Object.values(costs).map((cost) => `✗ ${cost}`);
      const others = [findBetter, `✓ ${found}`, comes, checking, noEngine, blunder];
      const messages = [...gains, ...losses, ...others];
      // On a phone, and where it has just enough room to share its row with all buttons
      for (const width of [360, 33 * 16 + 16]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await tooLong(status, messages), `${width} pixels`).toEqual([]);
      }

      // The narrower the page, the less room is next to the arrows. Then it stands above them.
      const reason = page.locator('p[aria-live]');
      const reasons = [...allReasons(why), reply, continuation, checksReason];
      // It is only as wide as its text, but the place that it is in has a width of its own.
      const room = async () => (await reason.locator('..').boundingBox())!.width;
      let width = 560;
      let before = Infinity;
      await page.setViewportSize({ width, height: 1000 });
      while ((await room()) < before) {
        before = await room();
        expect(await tooLong(reason, reasons), `next to the arrows, ${before} pixels`).toEqual([]);
        width -= 8;
        await page.setViewportSize({ width, height: 1000 });
      }
      expect(await tooLong(reason, reasons), 'above the arrows').toEqual([]);
    });
  });
}

/** Every sentence with every piece in it, and the name of every theme. */
function allReasons(t: typeof enWhy): string[] {
  const pieces = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'] as const;
  // When a blunder comes again, these also stand next to the best move, and say that it was in the
  // game: what the blunder has lost there, and that the player did not take back.
  const inGame = [
    ...['opponentMates', 'mateThreatened', 'threatened', 'newSquare', 'notTakenBack', 'trapped'],
    ...['theirsGetsThrough', 'theirsClearsTheWay', 'theirsGainsTime', 'yoursHasToMove'],
    ...['yoursCannotTakeBack', 'yoursCannotLeave', 'theirsAttacksBoth', 'theirsAttacksTwo'],
    ...['heldOffMate', 'walksIntoMate', 'takesEscape', 'standsInTheWay'],
    ...['covered', 'coveredBySame', 'stoodInFront', 'sameInFront'],
  ];
  const texts = Object.entries(t).flatMap(([key, text]) => {
    // Only the sentences end with a full stop.
    if (!text.endsWith('.')) return `${t.theme}: ${text}`;
    const says = key as (Motif | Reason)['says'];
    const sentences = pieces.flatMap((a) =>
      pieces.flatMap((b) => pieces.map((c) => sentence({ says, pieces: [a, b, c], moves: 5 }, t))),
    );
    return inGame.includes(key)
      ? sentences.flatMap((one) => [one, `${t.inGame}: ${one}`])
      : sentences;
  });
  return [...new Set(texts)];
}

/** Those of the texts that need more than two lines where an element stands. */
function tooLong(element: Locator, texts: string[]): Promise<string[]> {
  return element.evaluate((element, texts) => {
    const twoLines = 2 * parseFloat(getComputedStyle(element).lineHeight);
    return texts.filter((text) => {
      element.textContent = text;
      return element.scrollHeight > twoLines + 1;
    });
  }, texts);
}
