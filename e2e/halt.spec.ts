import { expect, test, type Page } from '@playwright/test';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import { NODES } from '../src/engine/engine';
import type { WrittenFinding } from '../src/why/cases.test-support';
import { play as playLine } from '../src/why/play.test-support';
import type { ScreenBoard } from './support/board';
import { knows, later, replaceEngine, tellLater } from './support/engine';
import {
  beginGame,
  findingsFor,
  goodMoves,
  inGame,
  longestReason,
  sensible,
  sitDown,
} from './support/game';
import { enlargeLetters, isInSight, placesOf } from './support/window';

// Most of this is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const status = (page: Page) => page.getByRole('status');
const button = (page: Page, name: string) => page.getByRole('button', { name });
/** The one sentence about why it was wrong. */
const reason = (page: Page) => page.locator('.why');

/** The pieces after these moves. */
const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);

/** What the real engine finds before and after some moves, most of them blunders. */
const found: Record<string, WrittenFinding> = {
  'e2e4 e7e5 g1f3 b8c6': { cp: 23, moves: 'd2d4 e5d4 f3d4 g8f6 d4c6 b7c6' },
  'e2e4 e7e5 g1f3 b8c6 f3g5': { cp: 593, moves: 'd8g5 b1c3 g5d8 c3d5 d7d6 f1c4 g8f6 d5f6' },
  'e2e4 e7e5 g1f3 b8c6 f3e5': { cp: 351, moves: 'c6e5 b1c3 e5g6 h2h4 h7h5 d2d4 c7c6 f1e2' },
  'e2e4 e7e5 g1f3 b8c6 f1b5': { cp: -25, moves: 'a7a6 b5a4 g8f6 d2d3' },
  'e2e4 e7e5 g1f3 b8c6 f3g5 d8g5 d2d4 g5g6': { cp: -592, moves: 'b1c3 c6d4 c1e3 f8b4' },
  'e2e4 e7e5 g1f3 b8c6 f3g5 d8g5 d2d4 g5g6 c1f4': {
    cp: 939,
    moves: 'e5f4 b1d2 c6d4 f1c4 f8e7 e1g1 g8h6 f1e1',
  },
  'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6': { mate: 1, moves: 'h5f7' },
  'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f3': { cp: 286, moves: 'c6d4 f3d1 f6e4 g1e2 d8h4 e1g1' },
  'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 d2d3': { cp: 835, moves: 'f6h5 g1f3 h7h6 c4d5 d8e7 d5c6' },
  'f2f3 e7e5': { cp: -65, moves: 'e2e3 d7d5 d2d4 b8c6' },
  'f2f3 e7e5 h2h3': { mate: 2, moves: 'd8h4 g2g3 h4g3' },
  'f2f3 e7e5 g2g4': { mate: 1, moves: 'd8h4' },
};

/** A blunder, and what the app has to show and say about it. */
interface Blunder {
  move: string;
  reply: string;
  cost: string;
  says: string;
}

/** Plays a blunder and looks at everything that the app shows, up to the opponent's reply. */
async function blunder(
  page: Page,
  board: ScreenBoard,
  before: string,
  { move, reply, cost, says }: Blunder,
): Promise<void> {
  await board.play(move);
  await expect(status(page)).toHaveText('That was a blunder');
  expect(await board.drawings()).toEqual([`${move.slice(2)}✗`]);
  await expect(reason(page), 'it says nothing before the reply').toHaveText('');
  await page.clock.runFor(1000);
  await expect(status(page)).toHaveText('The opponent’s reply');
  expect(await board.drawings('red'), 'the opponent would move').toEqual([reply]);
  await page.clock.runFor(1200);
  await expect(status(page)).toHaveText(`${cost} The opponent’s reply`);
  await board.shows(after(`${before} ${move} ${reply}`));
  await expect(reason(page)).toHaveText(says);
}

/** The board shows how it can go on, and then it goes back to the position before the blunder. */
async function boardGoesBack(page: Page, board: ScreenBoard, before: string, cost: string) {
  const back = `${cost}\nFind a better move`;
  await board.watchUntil(async () => (await status(page).innerText()) === back);
  await board.shows(after(before));
}

const material = 'This costs material';

const ways: {
  way: string;
  before: string;
  blunders: [Blunder, Blunder];
  /** The rest of the game, for the moves of the opponent in it. */
  rest: string;
  goOn: (page: Page, board: ScreenBoard) => Promise<void>;
  end: string;
}[] = [
  {
    way: 'a better move',
    before: 'e2e4 e7e5 g1f3 b8c6',
    blunders: [
      {
        move: 'f3g5',
        reply: 'd8g5',
        cost: material,
        says: 'Your knight gets taken on its new square.',
      },
      {
        move: 'f3e5',
        reply: 'c6e5',
        cost: material,
        says: 'Your knight gets taken on its new square.',
      },
    ],
    rest: 'f1b5 a7a6',
    goOn: async (page, board) => {
      await boardGoesBack(page, board, 'e2e4 e7e5 g1f3 b8c6', material);
      await board.play('f1b5');
    },
    end: 'It is your turn',
  },
  {
    way: 'the best move, once they have seen it',
    before: 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6',
    blunders: [
      {
        move: 'h5f3',
        reply: 'c6d4',
        cost: 'Your position gets worse',
        says: 'You have missed something.',
      },
      {
        move: 'd2d3',
        reply: 'f6h5',
        cost: material,
        says: 'That was already a threat: Your queen falls.',
      },
    ],
    rest: 'h5f7',
    goOn: async (page, board) => {
      await button(page, 'Hint').click();
      await board.shows(after('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6'));
      expect(await board.drawings()).toEqual(['h5']);
      await button(page, 'Show solution').click();
      await expect(reason(page)).toHaveText('You could have given mate at once.');
      expect(await board.drawings()).toEqual(['e8', 'h5f7']);
      await button(page, 'Play on with it').click();
    },
    end: 'Checkmate, you have won',
  },
  {
    way: 'their own move',
    before: 'f2f3 e7e5',
    blunders: [
      // On h2 the pawn protected g3, and on g2 it could still have gone in between.
      {
        move: 'h2h3',
        reply: 'd8h4',
        cost: 'This leads to mate',
        says: 'Before, your pawn held off the mate.',
      },
      {
        move: 'g2g4',
        reply: 'd8h4',
        cost: 'This leads to mate',
        says: 'Before, your pawn held off the mate.',
      },
    ],
    rest: 'g2g4 d8h4',
    goOn: (page) => button(page, 'Stay with my move').click(),
    end: `Checkmate, opponent ${sensible} has won`,
  },
];

for (const { way, before, blunders, rest, goOn, end } of ways) {
  test(`after two blunders in the same position, the player can go on with ${way}`, async ({
    page,
  }) => {
    const game = `${before} ${rest}`;
    await page.clock.install();
    await replaceEngine(page, goodMoves([game], found), ...findingsFor(game, 'black'));
    const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
    await play(before);
    const [first, second] = blunders;
    await blunder(page, board, before, first);
    await boardGoesBack(page, board, before, first.cost);
    await expect(reason(page)).toHaveText(first.says);
    await blunder(page, board, before, second);
    await goOn(page, board);
    await board.shows(after(game));
    await expect(status(page)).toHaveText(end);
    await expect(button(page, 'Show solution')).toBeHidden();
    await expect(reason(page)).toHaveText('');
    expect(await board.drawings()).toEqual([]);
  });
}

/** A game with two blunders of White. */
const twoBlunders = 'e2e4 e7e5 g1f3 b8c6 f3g5 d8g5 d2d4 g5g6 c1f4 e5f4';

test('whoever stays with every blunder plays on as if nothing had been said', async ({ page }) => {
  await page.clock.install();
  const findings = findingsFor(twoBlunders, 'black');
  await replaceEngine(page, goodMoves([twoBlunders], found), ...findings);
  const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
  await play('e2e4 e7e5 g1f3 b8c6');
  for (const [move, reply] of [
    ['f3g5', 'd8g5'],
    ['c1f4', 'e5f4'],
  ]) {
    const before = twoBlunders.slice(0, twoBlunders.indexOf(move!) - 1);
    if (move === 'c1f4') {
      await board.play('d2d4');
      await board.shows(after(before));
    }
    await board.play(move!);
    // Nobody has to wait for the reply.
    await expect(status(page)).toHaveText('That was a blunder');
    await button(page, 'Stay with my move').click();
    await board.shows(after(`${before} ${move} ${reply}`));
    await expect(status(page)).toHaveText('It is your turn');
  }
  await board.shows(after(twoBlunders));
});

test('whoever chooses something else at a halt does not want to resign any more', async ({
  page,
}) => {
  const { before } = ways[0]!;
  const game = `${before} d2d4 e5d4`;
  await replaceEngine(page, goodMoves([game], found), ...findingsFor(game, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
  await play(before);
  await board.play('f3g5');
  for (const choice of ['Hint', 'Show solution', 'Play on with it']) {
    await button(page, 'Resign').click();
    await expect(status(page)).toHaveText('Do you want to resign?');
    await button(page, choice).click();
    await expect(status(page)).not.toHaveText('Do you want to resign?');
  }
  await board.shows(after(game));
  await expect(status(page)).toHaveText('It is your turn');
});

test('the same game goes through without a halt, and without a word about it', async ({ page }) => {
  const findings = findingsFor(twoBlunders, 'black');
  // What the app tells the engine is only kept until there is another page.
  await page.goto('./#start');
  const told = await replaceEngine(page, goodMoves([twoBlunders], found), ...findings);
  const { play } = await beginGame(page, sensible, 'white');
  const said = await listen(page);
  await play(twoBlunders);
  await expect(status(page)).toHaveText('It is your turn');
  // The app does look at every move. It only keeps that to itself.
  const blunders = ['f3g5', 'c1f4'].map((move) => {
    const game = twoBlunders.slice(0, twoBlunders.indexOf(move) + 4);
    return `position fen ${INITIAL_FEN} moves ${game}, go nodes ${NODES}`;
  });
  await expect.poll(async () => (await told()).join(', ')).toContain(blunders[0]);
  await expect.poll(async () => (await told()).join(', ')).toContain(blunders[1]);
  expect((await said()).sort()).toEqual([
    'It is your turn, Take back, Resign',
    `Opponent ${sensible} is thinking, Take back, Resign`,
  ]);
});

test('what the engine still finds about a game that is over does not bring it back', async ({
  page,
}) => {
  const opening = 'e2e4 e7e5';
  const { knows: all } = goodMoves([opening]);
  const first = `${INITIAL_FEN} moves e2e4`;
  const answer = findingsFor(opening, 'black')[0];
  const open = knows({ ...all, [first]: later(`score cp 0 nodes 1 pv e7e5`) });
  await replaceEngine(page, open, answer, answer);
  const { play } = await beginGame(page, sensible, 'white');
  await play(opening);
  await button(page, 'Resign').click();
  await button(page, 'Yes, resign').click();
  await button(page, 'Another game').click();
  await tellLater(page);
  await button(page, `Opponent ${sensible}`).click();
  await button(page, 'Play normally').click();
  await play(opening);
  await expect(status(page)).toHaveText('It is your turn');
});

test('a draw on the board that throws away a win stops the game as well', async ({ page }) => {
  const before = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1';
  const draw = `${before} f6g8`;
  const better = `${before} e7e5 d2d4`;
  await page.clock.install();
  await replaceEngine(
    page,
    goodMoves([draw, better], { [before]: { cp: 900, moves: 'e7e5 d2d4' } }),
    ...findingsFor(better, 'white'),
  );
  const { board, play } = await beginGame(page, sensible, 'black', { halts: true });
  await play(before);
  await board.play('f6g8');
  await expect(status(page)).toHaveText('This leads to a draw That was a blunder');
  await expect(button(page, 'Another game'), 'it is not over yet').toBeHidden();
  await button(page, 'Stay with my move').click();
  await expect(status(page)).toHaveText('Draw: the same position three times');
  await expect(button(page, 'Another game')).toBeVisible();

  await button(page, 'Take back').click();
  await board.shows(after(before));
  await board.play('f6g8');
  await expect(status(page)).toHaveText('This leads to a draw That was a blunder');
  await boardGoesBack(page, board, before, 'This leads to a draw');
  await board.play('e7e5');
  await board.shows(after(better));
  await expect(status(page)).toHaveText('It is your turn');
});

test.describe('in German', () => {
  test.use({ locale: 'de-DE' });

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 1280, height: 600 },
  ]) {
    const screen = `${viewport.width} x ${viewport.height} pixels`;
    test(`with large letters, all of the reason is in sight at once: ${screen}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const { before } = ways[0]!;
      await replaceEngine(page, goodMoves([before], found), ...findingsFor(before, 'black'));
      await page.goto('./#play');
      await enlargeLetters(page);
      await button(page, `Gegner ${sensible}`).click();
      await button(page, 'Mit Halt beim Blunder').click();
      await expect(status(page)).toHaveText('Du bist am Zug');
      const { board, play } = sitDown(page, 'white');
      await play(before);
      await board.play('f3g5');
      await expect(reason(page)).toHaveText('Dein Springer wird auf dem neuen Feld geschlagen.');
      await isInSight(reason(page));
      // Whoever goes on needs the board again.
      await button(page, 'Lösung zeigen').click();
      await button(page, 'Damit weiterspielen').click();
      await expect(reason(page)).toHaveText('');
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    });
  }

  test('everything fits at a halt, and nothing moves', async ({ page }) => {
    // It looks at every step in many windows.
    test.slow();
    const { before } = ways[0]!;
    await replaceEngine(page, goodMoves([before], found), ...findingsFor(before, 'black'));
    await page.goto('./#play');
    const places = () => placesOf(page, '#play, a game', inGame(page));
    await button(page, `Gegner ${sensible}`).click();
    await button(page, 'Mit Halt beim Blunder').click();
    await expect(status(page)).toHaveText('Du bist am Zug');
    const { board, play } = sitDown(page, 'white');
    await play(before);
    // The board, and the two buttons that are always there
    const always = await places();
    expect(always).toHaveLength(3);

    await board.play('f3g5');
    await button(page, 'Tipp').click();
    await expect(status(page)).toHaveText('Das kostet Material Finde einen besseren Zug');
    // None of the sentences there is longer.
    await expect(reason(page)).toHaveText('Dein Springer wird auf dem neuen Feld geschlagen.');
    await reason(page).evaluate((one, text) => (one.textContent = text), longestReason);
    const atHalt = await places();
    expect(atHalt.slice(0, 3)).toEqual(always);
    // What comes with the solution has its place already.
    expect(atHalt).toHaveLength(7);
    await expect(button(page, 'Damit weiterspielen')).toBeHidden();
    await button(page, 'Lösung zeigen').click();
    await expect(button(page, 'Damit weiterspielen')).toBeVisible();
    expect(await places()).toEqual(atHalt);

    // While the app asks, Enter does not answer with a move.
    await button(page, 'Aufgeben').click();
    await expect(button(page, 'Ja, aufgeben')).toBeVisible();
    await expect(button(page, 'Damit weiterspielen')).toBeDisabled();
    expect(await places()).toEqual(atHalt);
    await page.keyboard.press('Enter');
    await button(page, 'Ja, aufgeben').click();
    await expect(status(page)).toHaveText('Du hast aufgegeben');
    expect((await places()).slice(0, 3)).toEqual(always);
  });
});

/** Everything that the page says beside the board from now on, and whether it draws on the board. */
async function listen(page: Page): Promise<() => Promise<string[]>> {
  const said = await page.evaluateHandle(() => {
    const said = new Set<string>();
    const look = () => {
      const texts = [...document.querySelectorAll<HTMLElement>('main :is(p, button, a)')];
      const drawing = '.cg-shapes :is(circle, line), .cg-custom-svgs text';
      const words = texts.map((one) => one.innerText);
      if (document.querySelector(drawing)) words.push('a drawing');
      said.add(words.join(', '));
    };
    look();
    const everything = { attributes: true, characterData: true, childList: true, subtree: true };
    new MutationObserver(look).observe(document.querySelector('main')!, everything);
    return said;
  });
  return () => said.evaluate((all) => [...all]);
}
