import { expect, test } from '@playwright/test';
import { demos } from '../content/demos';
import { exercises } from '../src/practice/exercises';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { ScreenBoard } from './support/board';
import { skipDemo } from './support/demo';
import { engineFiles, replaceEngine } from './support/engine';
import { readIn, save } from './support/progress';
import { afterKnight, openAt, stopAfterWrongMove } from './support/puzzle';
import { answer, servePuzzlesFor } from './support/round';
import { largeLettersFit, nothingOutside, wideLetters } from './support/window';

test.describe('with wide letters', () => {
  // WebKit takes much longer to draw a large board. German has the longer words.
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, locale: 'de-DE' });

  for (const exercise of exercises) {
    const { key } = exercise;
    test(`the demo for ${key} fits, comes by itself the first time and later when asked for`, async ({
      page,
    }) => {
      const { steps, question } = demos[key];
      const texts = [...steps.map(({ text }) => text.de), question.de];
      await servePuzzlesFor(page, exercise);
      await page.goto(`./#practice/${key}`);
      await page.addStyleTag({ content: wideLetters });
      const status = page.getByRole('status');
      await expect(status).toHaveText(texts[0]!);
      await page.clock.runFor('01:00');
      await expect(status).toHaveText(texts.at(-1)!);

      const board = new ScreenBoard(page);
      const places = async () => [
        await board.box(),
        await page.getByRole('button', { name: 'Zurück' }).boundingBox(),
      ];
      const nothingMoves = async (texts: string[], key: string) => {
        const before = await places();
        for (const text of texts) {
          await expect(status).toHaveText(text);
          expect(await places()).toEqual(before);
          await nothingOutside(page);
          await page.keyboard.press(key);
        }
      };
      await nothingMoves(texts.toReversed(), 'ArrowLeft');
      // From this width on, the button stands next to the text and leaves the least room for it.
      await page.setViewportSize({ width: 496, height: 720 });
      await expect.poll(async () => (await board.box()).width).toBe(480);
      await nothingMoves(texts, 'ArrowRight');

      await page.getByRole('button', { name: 'Du bist dran' }).click();
      await answer(page, () => true);
      await page.getByRole('link', { name: 'Üben' }).click();
      await page.locator(`a[href="#practice/${key}"]`).click();
      await expect(status).toHaveText('Finde den besten Zug für Weiß');
      await page.getByRole('button', { name: 'Beispiel' }).click();
      await expect(status).toHaveText(texts[0]!);
      await largeLettersFit(page);
      await page.clock.runFor('01:00');
      await expect(status).toHaveText(texts.at(-1)!);
      await largeLettersFit(page);
    });
  }
});

test('the demo comes by itself until there is a result, no matter on which device', async ({
  page,
}) => {
  await openAt(page, './#practice/doubleAttack', 'fork');
  const status = page.getByRole('status');
  const demo = demos.doubleAttack.steps[0]!.text.en;
  await expect(status).toHaveText(demo);
  await skipDemo(page);
  await expect(status).toHaveText('Find the best move for Black');
  await page.getByRole('link', { name: 'Practise' }).click();
  await page.getByRole('link', { name: 'Fork and discovered attack' }).click();
  await expect(status, 'after nothing but skipping it').toHaveText(demo);

  await page.goto('./#progress');
  await readIn(page, toFile([solvedElsewhere]));
  await expect(status).toHaveText('New results: 1');
  await page.goto('./#practice/doubleAttack');
  await expect(status).toHaveText('Find the best move for Black');
});

test('the demo goes on by itself until the player takes over, and again when told to', async ({
  page,
}) => {
  const board = await openAt(page, './#practice/removeDefender', 'deflection');
  board.bottom = 'white';
  const status = page.getByRole('status');
  const [first, second, third] = demos.removeDefender.steps.map(({ text }) => text.en);
  await expect(status).toHaveText(first!);
  await page.clock.runFor(3000);
  await expect(status).toHaveText(first!);
  await page.clock.runFor(5000);
  await expect(status).toHaveText(second!);
  await board.shows('3r2kR/ppp2qp1/8/8/2Q5/1P4P1/P4PK1/8');

  // Whoever goes back, forward or draws has a closer look, and has all the time.
  await page.getByRole('button', { name: 'Back' }).click();
  await page.clock.runFor('01:00');
  await expect(status).toHaveText(first!);
  await board.shows('3r2k1/ppp2qp1/8/8/2Q5/1P4P1/P4PK1/7R');
  expect(await board.drawings('blue'), 'what the player does').toEqual(['c4f7']);
  expect(await board.drawings('red'), 'what the opponent does').toEqual(['g8f7']);
  await page.getByRole('button', { name: 'Forward' }).click();
  await page.clock.runFor('01:00');
  await expect(status).toHaveText(second!);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(status).toHaveText(first!);
  await page.clock.runFor(6000);
  await expect(status).toHaveText(second!);
  await board.click('d8', 'right');
  await page.clock.runFor('01:00');
  await expect(status).toHaveText(second!);
  expect(await board.drawings()).toEqual(['d8', 'g8h8']);
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect(status).toHaveText(third!);

  // Not every mouse has a right button.
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.keyboard.down('Shift');
  await board.click('d8');
  await page.keyboard.up('Shift');
  await page.clock.runFor('01:00');
  await expect(status).toHaveText(first!);
});

test('in the middle of a puzzle, the player can ask for the demo and loses nothing', async ({
  page,
}) => {
  const board = await openAt(page, './#practice/removeDefender', 'deflection');
  const status = page.getByRole('status');
  const example = page.getByRole('button', { name: 'Example' });
  const { steps, question } = demos.removeDefender;
  const seeDemo = async () => {
    await example.click();
    await expect(status).toHaveText(steps[0]!.text.en);
    // This starts the demo again. The puzzle would go back to its first position.
    await page.keyboard.press('ArrowUp');
    await page.clock.runFor('01:00');
    await expect(status).toHaveText(question.en);
    await page.getByRole('button', { name: 'Your turn' }).click();
    await expect(status).toHaveText('Find the best move for Black');
  };

  // The opponent is about to move, but there is time for the demo.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await skipDemo(page);
  await seeDemo();
  await board.shows('8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2Q1P/r4BK1');
  await page.clock.resume();
  const begun = '8/5ppk/5n1p/3P4/4P3/3q1PP1/2R2QKP/r4B2';
  await board.shows(begun);

  await board.flip();
  await board.drag('d5', 'd6', 'right');
  await seeDemo();
  await board.shows(begun);
  expect(await board.drawings()).toEqual(['d5d6']);
  await board.drag('a1', 'f1');
  await board.shows('8/5ppk/5n1p/3P4/4P3/3q1PP1/2R3KP/5Q2');
  await board.drag('d3', 'c2');
  await expect(status).toHaveText('Solved');
  await expect(example).toBeHidden();

  await page.goto('./#progress');
  const [result] = JSON.parse((await save(page)).content).results;
  expect(result.duration, 'the time with the demo does not count').toBeLessThan(60_000);
});

test('from a wrong move on, nobody can ask for the demo, so nothing gets in the way of the reply', async ({
  page,
}) => {
  const board = await openAt(page, './#practice/doubleAttack', 'fork');
  await replaceEngine(page, ...afterKnight);
  // Until the engine has arrived, the reply is still being looked for.
  const arrival = Promise.withResolvers<void>();
  await page.route(engineFiles, async (route) => {
    await arrival.promise;
    await route.fallback();
  });
  await skipDemo(page);
  const status = page.getByRole('status');
  const example = page.getByRole('button', { name: 'Example' });
  await board.shows('4r3/2p3k1/p1Nppqpp/1p6/2P1pn2/PP4QP/5PP1/3R1RK1');
  await expect(example).toBeVisible();

  await board.drag('f4', 'h5');
  await expect(status).toHaveText('Not solved');
  await stopAfterWrongMove(page);
  await expect(example, 'while the reply is being looked for').toBeHidden();
  arrival.resolve();
  await expect(page.getByText('The opponent’s reply')).toBeVisible();
  await expect(example, 'while it is on the board').toBeHidden();
  await page.clock.runFor(1200);
  await expect(status).toHaveText('Just a missed chance');
  await expect(example).toBeHidden();
});

const solvedElsewhere: Result = {
  version: 1,
  id: 'elsewhere',
  device: 'another one',
  time: Date.UTC(2026, 0, 1),
  kind: 'exercise',
  round: 'elsewhere',
  exercise: 'doubleAttack',
  puzzle: { id: 'elsewhere', rating: 1400, deviation: 80, area: 'tactics' },
  solved: true,
  duration: 20_000,
};
