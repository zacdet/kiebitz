import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeBoardFen } from 'chessops/fen';
import { addressOf } from '../src/analysis/address';
import type { Case } from '../src/analysis/cases.test-support';
import { play, position } from '../src/why/play.test-support';
import { ScreenBoard, START } from './support/board';
import { blockEngine, later, replaceEngine, tellLater, watchEngine } from './support/engine';
import { suggestsSomething } from './support/home';
import {
  enlargeLetters,
  everythingFits,
  largeLettersFit,
  nothingOutside,
  wideLetters,
} from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const start = `${START} w KQkq - 0 1`;

const status = (page: Page) => page.getByRole('status');
const best = (page: Page) =>
  page.getByRole('list', { name: /^(Best moves for|Beste Züge für) / }).getByRole('button');
const moves = (page: Page) =>
  page.getByRole('list', { name: /^(Moves|Züge)$/ }).getByRole('button');

/** Checks what a screen reader says for each of these buttons. */
const areCalled = (buttons: Locator, names: string[]) =>
  expect.poll(() => buttons.evaluateAll((all) => all.map((one) => one.ariaLabel))).toEqual(names);

/** Checks how much of the bar next to the board is white, of a hundred. */
const isWhite = (page: Page, part: number) =>
  expect
    .poll(() =>
      page.locator('.bar div').evaluate((white) => {
        const { height } = white.parentElement!.getBoundingClientRect();
        return Math.round((100 * white.getBoundingClientRect().height) / height);
      }),
    )
    .toBe(part);

/**
 * Opens the analysis board with this position. In place of the engine, something else finds these.
 * Also returns what the app has told it so far, and whether it still looks for something.
 */
async function openWith(
  page: Page,
  fen: string,
  findings: (string[] | ReturnType<typeof later> | undefined)[] = [],
) {
  // The engine starts as soon as the analysis board is there. So another page comes first.
  await page.goto('./#sources');
  const told = await replaceEngine(page, ...findings);
  const isSearching = await watchEngine(page);
  await page.goto(`./${addressOf(position(fen))}`);
  const board = new ScreenBoard(page);
  await board.shows(fen.split(' ')[0]!);
  return { board, told, isSearching };
}

/** The pieces after these moves from the start of a game. */
const after = (moves: string) => makeBoardFen(play(start, moves).position.board);

/** What the engine says about the start of a game, more or less. */
const beginnings = [
  'score cp 35 nodes 1 pv e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6',
  'score cp 60 nodes 1 pv d2d4 g8f6',
  'score cp -120 nodes 1 pv g1f3 d7d5',
];

// These are the positions of which `pnpm analysis:cases` has asked the engine what it finds. The
// words are what follows from that for a player, put down by hand.
const { fens, expected } = {
  fens: (JSON.parse(readFileSync('src/analysis/cases.json', 'utf8')) as Case[]).map(
    ({ fen }) => fen,
  ),
  expected: [
    {
      words: 'Equal (+0.4)',
      best: ['e4: Equal (+0.4)', 'd4: Equal (+0.2)', 'knight f3: Equal (+0.2)'],
      arrow: 'e2e4',
      white: 53,
    },
    {
      words: 'White is slightly better (+0.7)',
      best: [
        'e3: White is slightly better (+0.7)',
        'e4: White is slightly better (+0.7)',
        'knight c3: White is slightly better (+0.6)',
      ],
      arrow: 'e2e3',
      white: 56,
    },
    {
      words: 'Black is winning (−4.3)',
      best: [
        'knight takes e5: Black is winning (−4.3)',
        'd takes e5: White is better (+1.9)',
        'bishop e6: White is better (+3.0)',
      ],
      arrow: 'c6e5',
      white: 17,
    },
    {
      words: 'White mates in 3 moves',
      best: [
        'rook b8 check: White mates in 3 moves',
        'rook b7: White is slightly better (+0.9)',
        'rook takes c5: Equal (+0.5)',
      ],
      arrow: 'b5b8',
      white: 100,
    },
    {
      words: 'Black mates in 3 moves',
      best: [
        'queen takes d1 check: Black mates in 3 moves',
        'rook f e8: White is slightly better (+1.3)',
        'g6: White is winning (+5.6)',
      ],
      arrow: 'd4d1',
      white: 0,
    },
  ],
};

for (const [i, { words, best: names, arrow, white }] of expected.entries()) {
  test(`says who is better, and which moves are best: ${words}`, async ({ page }) => {
    // The engine looks at three million positions. On GitHub, that takes ten seconds.
    test.setTimeout(60_000);
    await page.goto(`./${addressOf(position(fens[i]!))}`);
    await expect(status(page)).toHaveAttribute('aria-busy', 'false', { timeout: 50_000 });
    await expect(status(page)).toHaveText(words);
    await areCalled(best(page), names);
    expect(await new ScreenBoard(page).drawings()).toEqual([arrow]);
    await isWhite(page, white);
  });
}

test('a first answer comes at once, then a better one, and then the engine rests', async ({
  page,
}) => {
  const { board, told } = await openWith(page, start, [
    ['score cp 0 nodes 1 pv d2d4', 'score cp -10 nodes 1 pv e2e4', 'score cp -20 nodes 1 pv g1f3'],
    // The better one takes until somebody moves, and so does the first one about what is there then.
    undefined,
    undefined,
    beginnings,
    beginnings,
  ]);
  await expect(status(page)).toHaveText('Equal (0.0)');
  await expect(status(page)).toHaveAttribute('aria-busy', 'true');
  await expect(best(page).nth(1)).toHaveText('e4 −0.1');
  expect(await board.drawings()).toEqual(['d2d4']);

  // The words stay until there are new ones. The moves would be wrong by now.
  await board.play('e2e4');
  await expect(best(page)).toHaveCount(0);
  expect(await board.drawings()).toEqual([]);
  await expect(status(page)).toHaveText('Equal (0.0)');

  await page.keyboard.press('ArrowLeft');
  await expect(status(page)).toHaveText('Equal (+0.4)');
  await expect(status(page)).toHaveAttribute('aria-busy', 'false');
  expect(await board.drawings()).toEqual(['e2e4']);
  const searches = (await told()).filter((command) => command.startsWith('go'));
  expect(searches).toEqual([
    'go nodes 100000',
    'go nodes 3000000',
    'go nodes 100000',
    'go nodes 100000',
    'go nodes 3000000',
  ]);
});

test('you move for both sides, and the list leads back to every move', async ({ page }) => {
  const { board } = await openWith(page, start);
  await expect(status(page)).toHaveText('White to move');
  await board.play('e2e4 e7e5 g1f3 b8c6');
  await areCalled(moves(page), ['e4', 'e5', 'knight f3', 'knight c6']);
  await expect(moves(page).last()).toHaveAttribute('aria-current', 'true');
  // A picture stands for the piece, and it is a white one for both sides.
  await expect(moves(page).last()).toHaveText('c6');
  const picture = moves(page).last().locator('piece.white.knight');
  await expect(picture).toBeVisible();
  await expect(picture).toHaveCSS('background-image', /^url/);

  await moves(page).first().click();
  await board.shows(after('e2e4'));
  await page.keyboard.press('ArrowRight');
  await board.shows(after('e2e4 e7e5'));
  await expect(moves(page).nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(moves(page)).toHaveCount(4);

  // A new move replaces all that came after this position.
  await board.play('f1c4');
  await areCalled(moves(page), ['e4', 'e5', 'bishop c4']);
  await page.getByRole('button', { name: 'Start over' }).click();
  await board.shows(START);
  await expect(moves(page)).toHaveCount(0);
});

test('whoever starts over after a position that was handed over gets the start of a game', async ({
  page,
}) => {
  const { board } = await openWith(page, '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
  await page.getByRole('button', { name: 'Start over' }).click();
  await board.shows(START);
  await page.goBack();
  await board.shows('6k1/5ppp/8/8/8/8/8/R5K1');
});

test('a click on one of the best moves plays how it can go on, and then the board goes back', async ({
  page,
}) => {
  await page.clock.install();
  const { board } = await openWith(page, start, [beginnings, beginnings]);
  const first = best(page).first();
  await expect(first).toBeVisible();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  // One can see that as well, also without the mouse on it, as on a phone.
  await page.mouse.move(0, 0);
  const ground = (move: Locator) =>
    move.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await ground(first)).not.toBe(await ground(best(page).last()));

  // Only the first move is certain, and the app says so about the others.
  const words: (string | null)[] = [];
  const seen = await board.watchUntil(async (seen) => {
    words[seen.length] ??= await status(page).textContent();
    return seen.length > 1 && seen.at(-1) === START;
  });
  const played = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6'.split(' ');
  expect(seen).toEqual([...played.map((_, i) => after(played.slice(0, i + 1).join(' '))), START]);
  const equal = 'Equal (+0.4)';
  expect(words.slice(1)).toEqual([equal, ...Array(5).fill('How it can go on'), equal]);
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(moves(page)).toHaveCount(0);
});

test('whoever steps in while the board plays decides how it goes on', async ({ page }) => {
  await page.clock.install();
  const { board } = await openWith(page, start, [beginnings, beginnings]);
  const [first, second] = [best(page).first(), best(page).nth(1)];
  await expect(first).toBeVisible();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

  // With the arrow keys, there and back
  await first.click();
  await page.keyboard.press('ArrowRight');
  await page.clock.runFor(10_000);
  await board.shows(after('e2e4 e7e5'));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.clock.runFor(1000);
  await board.shows(START);
  await expect(first).toHaveAttribute('aria-pressed', 'false');

  // With another click
  await first.click();
  await page.clock.runFor(1000);
  await board.shows(after('e2e4'));
  await second.click();
  await page.clock.runFor(1000);
  await board.shows(after('d2d4'));
  await second.click();
  await page.clock.runFor(1000);
  await board.shows(START);

  // With a move. Then what the board has shown up to there belongs to the player.
  await second.click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.clock.resume();
  await board.shows(after('d2d4'));
  await board.play('c7c5');
  await areCalled(moves(page), ['d4', 'c5']);
});

test('the words and the bar are about the move that the board plays through', async ({ page }) => {
  const { board } = await openWith(page, start, [beginnings, beginnings]);
  await best(page).last().click();
  await board.shows(after('g1f3'));
  await page.keyboard.press('ArrowRight');
  await expect(status(page)).toHaveText('How it can go on');
  await isWhite(page, 39);
  await page.keyboard.press('ArrowLeft');
  await expect(status(page)).toHaveText('Black is slightly better (−1.2)');
  await isWhite(page, 39);
  // The arrow would be about the position before.
  expect(await board.drawings()).toEqual([]);
  await page.keyboard.press('ArrowLeft');
  await expect(status(page)).toHaveText('Equal (+0.4)');
  await isWhite(page, 53);
  expect(await board.drawings()).toEqual(['e2e4']);
});

test('while the board plays, the best moves stay, whatever the engine finds', async ({ page }) => {
  const others = ['d2d4', 'c2c4', 'b1c3'].map((move) => `score cp 70 nodes 1 pv ${move}`);
  const { isSearching } = await openWith(page, start, [beginnings, later(others)]);
  const first = best(page).first();
  await first.click();
  await tellLater(page);
  await expect.poll(isSearching).toBe(false);
  const names = ['e4: Equal (+0.4)', 'd4: White is slightly better (+0.6)'];
  await areCalled(best(page), [...names, 'knight f3: Black is slightly better (−1.2)']);
  await expect(first).toHaveAttribute('aria-pressed', 'true');

  await first.click();
  const better = 'White is slightly better (+0.7)';
  await areCalled(best(page), [`d4: ${better}`, `c4: ${better}`, `knight c3: ${better}`]);
  await expect(status(page)).toHaveText(better);
});

test('whoever takes hold of a piece while the board plays has time to move it', async ({
  page,
}) => {
  await page.clock.install();
  const { board } = await openWith(page, start, [beginnings, beginnings]);
  await expect(best(page).first()).toBeVisible();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await best(page).first().click();
  await page.clock.runFor(1000);
  await board.shows(after('e2e4'));
  const [from, to] = [await board.point('g8'), await board.point('f6')];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y);
  await page.clock.runFor(10_000);
  await page.mouse.up();
  await page.clock.resume();
  await areCalled(moves(page), ['e4', 'knight f6']);
});

test('a double click on one of the best moves is one click', async ({ page }) => {
  const { board } = await openWith(page, start, [beginnings, beginnings]);
  await best(page).first().dblclick();
  await expect(best(page).first()).toHaveAttribute('aria-pressed', 'true');
  await board.shows(after('e2e4'));
});

test('the bar turns with the board', async ({ page }) => {
  const { board } = await openWith(page, start, [beginnings, beginnings]);
  await isWhite(page, 53);
  /** How far the white part is from the upper end of the bar, and how far from the lower one. */
  const gaps = () =>
    page.locator('.bar div').evaluate((white) => {
      const [part, bar] = [white, white.parentElement!].map((one) => one.getBoundingClientRect());
      return [part!.top - bar!.top, bar!.bottom - part!.bottom].map(Math.round);
    });
  expect((await gaps())[1]).toBe(0);
  await board.flip();
  expect((await gaps())[0]).toBe(0);
  await isWhite(page, 53);
});

for (const { fen, move, words, white } of [
  { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', move: 'a1a8', words: 'Checkmate', white: 100 },
  { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', move: 'f1f7', words: 'Stalemate', white: 50 },
  { fen: '8/8/4k3/8/8/3rK3/8/8 w - - 0 1', move: 'e3d3', words: 'Draw: too few pieces', white: 50 },
]) {
  test(`the app sees for itself that the game is over: ${words}`, async ({ page }) => {
    const { board, told } = await openWith(page, fen);
    await expect.poll(told).toContain('go nodes 100000');
    await board.play(move);
    await expect(status(page)).toHaveText(words);
    await expect(status(page)).toHaveAttribute('aria-busy', 'false');
    await isWhite(page, white);
    await expect(best(page)).toHaveCount(0);
    await expect(page.getByText('Best moves')).toBeHidden();
    expect((await told()).filter((command) => command.startsWith('go'))).toHaveLength(1);
  });
}

test('the engine stops when nobody looks at the position any more', async ({ page }) => {
  const { told } = await openWith(page, start);
  await expect.poll(told).toContain('go nodes 100000');
  expect(await told()).not.toContain('stop');
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await expect.poll(told).toContain('stop');
});

test('without the engine, the app says so, and the board still works', async ({ page }) => {
  await blockEngine(page);
  await page.goto('./#analysis');
  await expect(status(page)).toHaveText('The chess engine does not start');
  await expect(page.getByText('Best moves')).toBeHidden();
  await new ScreenBoard(page).play('e2e4 e7e5');
  await areCalled(moves(page), ['e4', 'e5']);
});

test('its code is only loaded when somebody opens it, and with a new page if that fails', async ({
  page,
}) => {
  const itsCode = /\/AnalysisBoard-[^/]*\.js$/;
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.route(itsCode, (route) => route.abort());
  await page.goto('./#start');
  await suggestsSomething(page);
  await page.waitForLoadState('networkidle');
  expect(asked.filter((url) => itsCode.test(url))).toEqual([]);

  await page.getByRole('link', { name: 'Analyse' }).click();
  await expect(page.getByRole('alert')).toHaveText('The analysis board could not be loaded');
  await page.unroute(itsCode);
  // Some browsers would never ask for it again on the same page.
  const newPage = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Try again' }).click();
  await newPage;
  await expect(status(page)).toHaveText('Equal (+0.4)');
});

test.describe('in German, with wide letters', () => {
  test.use({ locale: 'de-DE' });

  // Black can be slightly better here, which takes the most words. And hardly any moves are longer
  // to write than those that White has.
  const crowded = '3q1k2/2Pn1ppp/1N6/4N3/8/8/5PPP/R3K3 w Q - 0 1';
  const forWhite = [
    'score mate 1 nodes 1 pv c7d8q',
    'score cp 500 nodes 1 pv b6d7 f8g8 e1c1 d8c7',
    'score cp 400 nodes 1 pv e1c1 d7b6',
  ];
  const forBlack = [
    'score cp 80 nodes 1 pv d8c7',
    'score cp 20 nodes 1 pv d7b6',
    'score cp 10 nodes 1 pv d7e5',
  ];

  for (const { width, height, beside, letters = 1 } of [
    { width: 1280, height: 720, beside: true },
    { width: 1280, height: 600, beside: true },
    { width: 1280, height: 720, beside: true, letters: 2 },
    // The window of the Mac app when it is opened for the first time
    { width: 800, height: 960, beside: false },
    { width: 480, height: 640, beside: false },
    { width: 360, height: 640, beside: false },
    { width: 360, height: 640, beside: false, letters: 1.5 },
    { width: 360, height: 640, beside: false, letters: 2 },
  ]) {
    const size = `${width} x ${height}${letters === 1 ? '' : ` with letters times ${letters}`}`;
    test(`all of it stands ${beside ? 'next to' : 'below'} the board, which never moves: ${size}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      const { board } = await openWith(page, crowded, [
        undefined,
        forBlack,
        forBlack,
        forWhite,
        forWhite,
      ]);
      await page.addStyleTag({ content: wideLetters });
      if (letters !== 1) await enlargeLetters(page, letters);
      // On a phone with large letters, the page scrolls, and some of the moves need two lines.
      const fits = beside || letters === 1;
      const flip = page.getByRole('button', { name: 'Brett drehen' });
      const places = async () => ({
        board: await board.box(),
        bar: (await page.locator('.bar').boundingBox())!,
        best: (await page.locator('.best').boundingBox())!.y,
        // What comes after them
        ...(fits && {
          moves: (await page.locator('.moves').boundingBox())!.y,
          flip: await flip.boundingBox(),
        }),
      });
      const before = await places();
      const nothingMoves = async (words: string) => {
        await expect(status(page)).toHaveText(words);
        expect(await places()).toEqual(before);
        if (fits) await nothingOutside(page);
      };

      const [square, words] = [before.board, (await status(page).boundingBox())!];
      if (beside) expect(words.x).toBeGreaterThan(square.x + square.width);
      else expect(words.y).toBeGreaterThan(square.y + square.height);
      expect(before.bar.height).toBe(square.height);
      // There is enough room beside it, so it is almost as high as the window.
      if (beside && letters === 1) expect(square.height).toBeGreaterThan(0.85 * height);

      await nothingMoves('Weiß am Zug');
      await board.play('h2h3');
      await nothingMoves('Schwarz steht etwas besser (−0,8)');
      await page.keyboard.press('ArrowLeft');
      await nothingMoves('Weiß setzt in einem Zug matt');
      // To click it with the mouse, a test would first scroll there.
      await best(page).nth(1).dispatchEvent('click');
      await nothingMoves('So kann es weitergehen');
      await best(page).nth(1).dispatchEvent('click');
      await board.shows(crowded.split(' ')[0]!);
      await board.play('c7d8');
      await page.getByRole('button', { name: 'Dame', exact: true }).click();
      await nothingMoves('Schachmatt');
    });
  }

  test('nobody has to scroll, and with large letters nothing lies on anything else', async ({
    page,
  }) => {
    await openWith(page, crowded, [forWhite, forWhite]);
    await page.addStyleTag({ content: wideLetters });
    await expect(best(page)).toHaveCount(3);
    await everythingFits(page);
    await largeLettersFit(page);
  });

  test('a long list only scrolls itself, and shows the move that is on the board', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 1150 });
    const { board } = await openWith(page, start, [beginnings, beginnings]);
    // With these, there is one turn on every line.
    await enlargeLetters(page);
    // The board plays six moves. With the next one, all of them are in the list.
    await best(page).first().click();
    await page.keyboard.press('ArrowDown');
    await board.play('b5a4 g8f6 e1g1 f8e7 f1e1 b7b5');
    await expect(moves(page)).toHaveCount(12);
    await expect(moves(page).last()).toBeInViewport({ ratio: 1 });
    await expect(moves(page).first()).not.toBeInViewport();
    await page.keyboard.press('ArrowUp');
    await expect(moves(page).first()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => scrollY)).toBe(0);

    // Whoever looks at another part of it keeps that while the board plays by itself.
    await moves(page).last().scrollIntoViewIfNeeded();
    await best(page).last().click();
    await expect(status(page)).toHaveText('So kann es weitergehen');
    await expect(moves(page).last()).toBeInViewport({ ratio: 1 });
  });
});
