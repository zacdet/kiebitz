import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { makeSquare, parseSquare } from 'chessops/util';
import { part, readPng, SIGNATURE, writePng, type WholePicture } from '../scripts/png';
import { asFen, lettersOf } from '../src/image/letters';
import { openPicture } from '../src/image/open';
import { readPicture } from '../src/image/read';
import { named, open, pathOf, weights, withCopies } from '../src/image/screenshots.test-support';
import { moves, openWith, status } from './support/analysis';
import { ScreenBoard, START, type Box } from './support/board';
import { test as online } from './support/website';
import { largeLettersFit, nothingOutside, pressBack } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const start = `${START} w KQkq - 0 1`;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const picture = (page: Page) => page.getByRole('group', { name: /^(Your picture|Dein Bild)$/ });

/** The ways in which a file gets into the app. */
const ways = {
  chosen: async (page: Page, path: string) => {
    const dialog = page.waitForEvent('filechooser');
    await button(page, 'Open a screenshot').click();
    await (await dialog).setFiles(path);
  },
  pasted: (page: Page, path: string) => hand(page, 'paste', readFileSync(path)),
  dropped: (page: Page, path: string) => hand(page, 'drop', readFileSync(path)),
};

/** Hands a file to the page as the browser does. Playwright cannot paste or drop one. */
async function hand(page: Page, how: 'paste' | 'drop', file: Buffer, type = 'image/png') {
  await page.evaluate(
    ([how, bytes, type]) => {
      const data = new DataTransfer();
      const content = Uint8Array.from(atob(bytes), (letter) => letter.charCodeAt(0));
      data.items.add(new File([content], 'file', { type }));
      const init = { bubbles: true, cancelable: true };
      const tell = (event: Event) => document.body.dispatchEvent(event);
      if (how === 'paste')
        return tell(new ClipboardEvent('paste', { ...init, clipboardData: data }));
      // The browser lets go of it only if the page has agreed to that before.
      const isRefused = tell(new DragEvent('dragover', { ...init, dataTransfer: data }));
      return isRefused || tell(new DragEvent('drop', { ...init, dataTransfer: data }));
    },
    [how, file.toString('base64'), type] as const,
  );
}

/** Waits until the app has read it. On GitHub, that may take WebKit more than five seconds. */
const isRead = (page: Page) =>
  expect(status(page)).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });

/** Pastes one of the pictures that `pnpm screenshots` has drawn, such as "first/light-1". */
async function paste(page: Page, name: string) {
  await ways.pasted(page, pathOf(named(name)));
  await isRead(page);
}

/** On three squares of this picture, one sees the king and what stands there both at once. */
const unclear = () =>
  writePng(withCopies(named('first/light-1'), { a7: 'g7', b6: 'g7', e5: 'g7' }, 0.5));

/** The squares on which the app asks whether they are right. */
const doubts = async (board: ScreenBoard) =>
  (await board.drawings()).filter((sign) => sign.endsWith('?')).map((sign) => sign.slice(0, 2));

/** The address of a position, of which only the first two fields are not as always. */
const addressOf = (fen: string, turn: 'w' | 'b') =>
  new RegExp(`#analysis/${fen.replaceAll('/', '.?')}_${turn}_-_-_0_1$`);

for (const [how, bring] of Object.entries(ways)) {
  test(`a picture that is ${how} leads to its position, and on to the best moves`, async ({
    page,
  }) => {
    const { fen } = named('first/light-6');
    const found = ['g5h4', 'e8f8', 'h7h5'].map((move) => `score cp 500 nodes 1 pv ${move}`);
    const { board, told } = await openWith(page, start, [undefined, found]);
    // Otherwise it would find that about the position before.
    await expect.poll(async () => (await told()).at(-1)).toMatch(/^go /);
    await bring(page, pathOf(named('first/light-6')));
    await isRead(page);
    await board.shows(fen!);
    // Nobody can tell from the picture.
    await expect(status(page)).toHaveText('Whose move is it?');
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await page.getByText('Black to move').click();
    await button(page, 'Done').click();
    await expect(status(page)).toHaveText('Black is winning (−5.0)');
    await board.shows(fen!);
    await expect(page).toHaveURL(addressOf(fen!, 'b'));
  });
}

online('without the internet, all of them still lead there', async ({ page, website }) => {
  // Three pictures, one after the other
  test.slow();
  website.cacheControl = 'no-store';
  await page.goto('./#start');
  await expect(page.getByText('Ready offline')).toBeVisible();
  await website.stop();
  await page.getByRole('link', { name: 'Analyse' }).click();
  const board = new ScreenBoard(page);
  for (const bring of Object.values(ways)) {
    await board.shows(START);
    await bring(page, pathOf(named('first/light-6')));
    await isRead(page);
    await board.shows(named('first/light-6').fen!);
    await button(page, 'Cancel').click();
  }
});

/** Two of every kind. `pnpm test` says how many of them are right. */
const twenty = [
  ['light-1', 'dark-4', 'none-1', 'cropped-1', 'phone-6'],
  ['two-1', 'last-move-1', 'arrows-1', 'light-3', 'black-1'],
  ['screen-1', 'none-2', 'dark-1', 'arrows-6', 'last-move-6'],
  ['phone-3', 'cropped-4', 'black-3', 'two-2', 'screen-6'],
];

for (const names of twenty) {
  test(`reads ${names.join(', ')} as in “pnpm test”`, async ({ page }) => {
    // Five pictures, one after the other, and each of them twice
    test.setTimeout(90_000);
    const { board } = await openWith(page, start);
    for (const name of names.map((name) => `first/${name}`)) {
      await ways.pasted(page, pathOf(named(name)));
      // Meanwhile, the browser does the same.
      const reading = readPicture(open(named(name)), weights);
      await isRead(page);
      if (reading.kind !== 'board') {
        const said = reading.kind === 'none' ? /^No board found/ : /^Several boards found/;
        await expect(status(page), name).toHaveText(said);
        continue;
      }
      board.bottom = reading.below;
      await board.shows(reading.fen);
      expect(await doubts(board), name).toEqual(reading.unsure.map(makeSquare).sort());
      const side = reading.below === 'white' ? 'White' : 'Black';
      const isAsked = expect(status(page), name);
      const question = new RegExp(`^Is ${side} at the bottom\\?`);
      if (reading.isViewSure) await isAsked.not.toHaveText(question);
      else await isAsked.toHaveText(question);
    }
  });
}

test('whatever a picture leaves open, somebody has to say', async ({ page }) => {
  // The test reads the picture as well.
  test.slow();
  const file = unclear();
  const reading = readPicture(readPng(file), weights);
  if (reading.kind !== 'board') throw new Error('There is a board');
  expect(reading.unsure.map(makeSquare)).toEqual(['a7', 'b6', 'e5']);

  const { board, isSearching } = await openWith(page, start);
  await hand(page, 'paste', file);
  await isRead(page);
  await board.shows(reading.fen);
  await expect.poll(() => doubts(board)).toEqual(['a7', 'b6', 'e5']);
  await expect(status(page)).toHaveText(/^Is there a black \w+ in the circle\?/);
  await expect(button(page, 'Done')).toHaveCount(0);
  // The engine would take up memory that the picture needs.
  expect(await isSearching()).toBe(false);

  const pieces = page.getByRole('group', { name: 'White' });
  const place = await pieces.boundingBox();

  // The circle goes from one to the next, on the board and on the picture.
  const circles = async () => (await board.drawings()).filter((sign) => sign.length === 2);
  expect(await circles()).toEqual(['a7']);
  // The second click of a double click is not meant for the next one.
  await button(page, 'Yes').dblclick();
  await expect.poll(() => doubts(board)).toEqual(['b6', 'e5']);
  expect(await circles()).toEqual(['b6']);

  // Whoever changes the square has looked at it as well.
  await button(page, 'Delete').click();
  await board.click('b6');
  await button(page, 'Delete').click();
  await expect.poll(() => doubts(board)).toEqual(['e5']);
  await button(page, 'Yes').click();
  await expect.poll(() => doubts(board)).toEqual([]);

  // Where the app has not been sure so often, there may be more that it has not noticed.
  await expect(status(page)).toHaveText(/^Much is uncertain here\./);
  await expect(button(page, 'Done')).toHaveCount(0);
  await button(page, 'Yes').click();
  await expect(status(page)).toHaveText('Whose move is it?');
  // However long the sentences are, nothing below them moves.
  expect(await pieces.boundingBox()).toEqual(place);
  await page.getByText('White to move').click();
  await expect(status(page)).toHaveText(/^Compare board and picture,/);
  await button(page, 'Done').click();
  await expect(moves(page)).toHaveCount(0);
  await expect(page).toHaveURL(addressOf(without(reading.fen, 'b6'), 'w'));
});

/** The same position without the piece on this square. */
function without(fen: string, square: string): string {
  const letters = lettersOf(fen);
  letters[parseSquare(square)! ^ 56] = '.';
  return asFen(letters);
}

test('whoever sees that the other side sits at the bottom turns all of it around', async ({
  page,
}) => {
  // With so few pawns, and all of them far from home, nobody can tell without knowing the game.
  const { fen } = named('first/phone-3');
  const { board } = await openWith(page, start);
  await paste(page, 'first/phone-3');
  await expect(status(page)).toHaveText('Is Black at the bottom? If not, turn it around.');
  await button(page, 'Turn around').click();
  // White is in check now, so it has to be the one to move.
  await board.shows(fen!);
  await expect(page.getByRole('radio', { name: 'White to move' })).toBeChecked();
  await button(page, 'Done').click();
  await expect(page).toHaveURL(addressOf(fen!, 'w'));
  await board.shows(fen!);
});

test('without a board, or with two of them, the app asks where to look', async ({
  page,
  browserName,
}) => {
  // The test reads the picture as well.
  test.slow();
  const file = open(named('first/two-1'));
  const several = readPicture(file, weights);
  if (several.kind !== 'several') throw new Error('There are two');
  const [first, second] = several.boards.map((area) => readPicture(file, weights, area));
  if (first?.kind !== 'board' || second?.kind !== 'board') throw new Error('Both can be read');

  const { board } = await openWith(page, start);
  await paste(page, 'first/none-1');
  await expect(status(page)).toHaveText('No board found. Draw a frame around it on the picture.');
  await expect(page.locator('cg-board')).toHaveCount(0);
  // Whoever lets go of the mouse next to the picture has let go of it.
  const { x, y, width, height } = (await picture(page).boundingBox())!;
  await page.mouse.move(x + 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x - 8, y + height / 2);
  await page.mouse.up();
  await page.mouse.move(x + width / 2, y + height / 2);
  await expect(picture(page).locator('.frame')).toHaveCount(0);

  // Whoever sets up the position by hand still has the picture to look at.
  const goBack = () => pressBack(page, browserName);
  for (const leave of [goBack, () => button(page, 'Cancel').click()]) {
    await button(page, 'Set up position').click();
    await board.shows(START);
    await expect(status(page)).toHaveText(/^Choose a piece and then a square,/);
    await expect(picture(page)).toBeVisible();
    await button(page, 'Clear board').click();
    await button(page, 'Starting position').click();
    await leave();
    await expect(status(page)).toHaveText(/^No board found/);
  }

  await paste(page, 'first/two-1');
  await expect(status(page)).toHaveText('Several boards found. Tap the right one.');
  const boards = page.getByRole('button', { name: /^Board \d$/ });
  await expect(boards).toHaveCount(2);
  const frame = (await boards.last().boundingBox())!;
  // Hardly anybody holds the mouse quite still.
  const { x: left, y: top } = (await boards.first().boundingBox())!;
  await page.mouse.move(left + 20, top + 20);
  await page.mouse.down();
  await page.mouse.move(left + 28, top + 20);
  await page.mouse.up();
  await isRead(page);
  board.bottom = first.below;
  await board.shows(first.fen);

  // From the wrong one, the way back leads to where one chooses. Whoever draws a frame around the
  // other one gets that one, even if it is a bit off.
  await goBack();
  await expect(boards).toHaveCount(2);
  await drawFrame(page, frame);
  await isRead(page);
  board.bottom = second.below;
  await board.shows(second.fen);

  // From the position, it does not come by any of these steps, however many there were.
  await button(page, 'Done').click();
  await expect(status(page)).toHaveText(/^White to move\. /);
  await button(page, 'Done').click();
  await expect(page).toHaveURL(addressOf(second.fen, 'w'));
  await goBack();
  await expect(page).toHaveURL(/_w_KQkq_-_0_1$/);
  await board.shows(START);
  await goBack();
  await expect(page).toHaveURL(/#sources$/);
});

test('if one of several boards is none, the others are still there to choose', async ({ page }) => {
  // Three pictures, one after the other
  test.slow();
  const shot = named('first/light-1');
  const { board } = await openWith(page, start);
  await hand(page, 'paste', withPattern(open(shot)));
  await isRead(page);
  const boards = page.getByRole('button', { name: /^Board \d$/ });
  await expect(boards).toHaveCount(2);
  const places = await boards.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().x));
  await boards.nth(places.indexOf(Math.min(...places))).click();
  await isRead(page);
  await expect(status(page)).toHaveText(/^No board found/);
  await expect(boards).toHaveCount(1);
  await boards.click();
  await isRead(page);
  await board.shows(shot.fen!);
  await page.goBack();
  await expect(boards).toHaveCount(2);
});

/** The same picture with something on its left that only looks like a board. */
function withPattern({ width, height, data }: WholePicture): Buffer {
  const all = { width: height + width, height, data: new Uint8ClampedArray(0) };
  all.data = new Uint8ClampedArray(all.width * height * 4).fill(255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < height; x++) {
      const isDark = (Math.floor((8 * x) / height) + Math.floor((8 * y) / height)) % 2;
      const colour = isDark ? [181, 136, 99] : [240, 217, 181];
      all.data.set(colour, (y * all.width + x) * 4);
    }
    all.data.set(data.subarray(y * width * 4, (y + 1) * width * 4), (y * all.width + height) * 4);
  }
  return writePng(all);
}

/** Draws a frame around something, about as well as people do it. */
async function drawFrame(page: Page, { x, y, width, height }: Box) {
  await page.mouse.move(x - 2, y - 3);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 3 });
  // Another finger that leaves the screen does not end it.
  await picture(page).dispatchEvent('pointerup', { pointerId: 99 });
  await page.mouse.move(x + width + 3, y + height + 2, { steps: 3 });
  await page.mouse.up();
}

test('the browser opens what the app does not know, and what is clear there is white', async ({
  page,
}) => {
  const { board } = await openWith(page, start);
  // On this one, the light squares are white.
  const shot = named('first/light-6');
  await hand(page, 'paste', withClearPoints(open(shot)));
  await isRead(page);
  await board.shows(shot.fen!);
  // Next to it, one sees that board, with a frame around it.
  const seen = (await openPicture(await fileOf(picture(page).locator('img'))))!;
  const reading = readPicture(seen, weights);
  if (reading.kind !== 'board') throw new Error('There is no board on it');
  expect(reading.fen).toBe(shot.fen);
  const { x, y, width } = reading.board;
  // The middle of the first square, where no piece stands
  const at = 3 * Math.round(x + width / 16);
  const middle = seen.lines(Math.round(y + width / 16), 1).slice(at, at + 3);
  expect([...middle]).toEqual([255, 255, 255]);
  const whole = (await picture(page).boundingBox())!;
  const frame = (await picture(page).locator('.frame').boundingBox())!;
  const scale = whole.width / seen.width;
  expect(Math.abs(frame.x - whole.x - x * scale)).toBeLessThan(3);
  expect(Math.abs(frame.y - whole.y - y * scale)).toBeLessThan(3);
  expect(Math.abs(frame.width - width * scale)).toBeLessThan(3);
});

/** The file of a picture that is in its address. */
const fileOf = async (image: Locator) =>
  new Blob([Buffer.from((await image.getAttribute('src'))!.split(',')[1]!, 'base64')]);

/** The same picture with two bytes for each number, and one can see through whatever is white. */
function withClearPoints({ width, height, data }: WholePicture): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([16, 6], 8);
  // Every line begins with a byte that says how it is written.
  const lines = Buffer.alloc(height * (1 + 8 * width));
  for (let i = 0; i < width * height; i++) {
    const [red, green, blue] = data.subarray(4 * i);
    const opaque = red! + green! + blue! === 3 * 255 ? 0 : 255;
    const numbers = [red!, green!, blue!, opaque].flatMap((byte) => [byte, byte]);
    lines.set(numbers, 8 * i + Math.floor(i / width) + 1);
  }
  const parts = [part('IHDR', head), part('IDAT', deflateSync(lines)), part('IEND', Buffer.of())];
  return Buffer.concat([SIGNATURE, ...parts]);
}

test('says what is wrong with a file, and tries again', async ({ page }) => {
  const { board } = await openWith(page, start);
  await hand(page, 'paste', Buffer.from('%PDF-1.7'), 'application/pdf');
  await expect(status(page)).toHaveText('This file cannot be opened as a picture');
  await button(page, 'Cancel').click();
  await board.shows(START);

  const recogniser = /\/recogniser-[^/]*\.bin$/;
  await page.route(recogniser, (route) => route.abort());
  await paste(page, 'first/light-1');
  await expect(status(page)).toHaveText('What it takes to read pictures could not be loaded');
  await page.unroute(recogniser);
  await button(page, 'Try again').click();
  await isRead(page);
  await board.shows(named('first/light-1').fen!);
});

test('the way back leads from the picture to the analysis board as it was', async ({ page }) => {
  // Five pictures, one after the other
  test.slow();
  const { board } = await openWith(page, start);
  await board.play('e2e4');
  await expect(moves(page)).toHaveCount(1);
  for (const leave of [() => page.goBack(), () => button(page, 'Cancel').click()]) {
    // There is a board on the first one, and none on the second one.
    for (const [name, sign] of [
      ['first/black-1', button(page, 'Clear board')],
      ['first/none-1', page.getByText(/^No board found/)],
    ] as const) {
      await paste(page, name);
      await expect(sign).toBeVisible();
      await leave();
      // Black was at the bottom of the picture, but not here.
      await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
      await expect(moves(page)).toHaveCount(1);
    }
  }

  // A picture may also come while the app asks who can still castle.
  await button(page, 'Set up position').click();
  await button(page, 'Done').click();
  await expect(status(page)).toHaveText(/^Black to move\. /);
  await paste(page, 'first/none-1');
  await expect(status(page)).toHaveText(/^No board found/);
  await button(page, 'Set up position').click();
  await expect(button(page, 'Clear board')).toBeVisible();
  // Whoever holds down the button of the browser can also go back several steps at once.
  await page.evaluate(() => history.go(-2));
  await board.shows('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  await expect(moves(page)).toHaveCount(1);
});

test('whoever does not wait for the picture gets it next to the board', async ({ page }) => {
  await openWith(page, start);
  let goOn = () => {};
  const isClicked = new Promise<void>((resolve) => (goOn = resolve));
  // Without that, the app cannot even open it.
  await page.route(/\/worker-[^/]*\.js$/, async (route) => {
    await isClicked;
    await route.continue();
  });
  await ways.pasted(page, pathOf(named('first/none-1')));
  await button(page, 'Set up position').click();
  await expect(picture(page)).toHaveCount(0);
  goOn();
  await expect(picture(page)).toBeVisible();
});

test.describe('with the longer German words', () => {
  test.use({ locale: 'de-DE' });

  test('the board stays where it is, and there is room for the picture', async ({ page }) => {
    await openWith(page, start);
    const windows = [
      { width: 1280, height: 720 },
      { width: 1280, height: 600 },
      // The window of the Mac app when it is opened for the first time
      { width: 800, height: 960 },
      { width: 390, height: 763 },
      { width: 360, height: 640 },
    ];
    const places = async () => {
      const found = [];
      for (const size of windows) {
        await page.setViewportSize(size);
        found.push(await page.locator('cg-board').boundingBox());
      }
      return found;
    };
    const before = await places();
    await hand(page, 'paste', unclear());
    await isRead(page);
    await expect(button(page, 'Stimmt')).toBeVisible();
    expect(await places()).toEqual(before);

    for (const size of windows.slice(0, 3)) {
      await page.setViewportSize(size);
      await expect(() => nothingOutside(page), `${size.width} pixels`).toPass({ timeout: 2_000 });
    }
    // On a phone there is not enough room for all of it. The board, the question and the picture
    // can be seen at the same time nevertheless.
    for (const size of windows.slice(3)) {
      await page.setViewportSize(size);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      for (const part of [page.locator('cg-board'), status(page), button(page, 'Stimmt')]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      await expect(picture(page)).toBeInViewport({ ratio: 0.7 });
    }

    // The sentences take turns, and nothing below them moves.
    await page.evaluate(() => scrollTo(0, 0));
    const pieces = page.getByRole('group', { name: 'Weiß' });
    const place = await pieces.boundingBox();
    // Four things are open. Of three quick clicks, only the second one does not count.
    for (const clickCount of [3, 1, 1]) {
      await button(page, 'Stimmt').click({ clickCount });
      expect(await pieces.boundingBox()).toEqual(place);
    }
    await page.getByText('Weiß am Zug').click();
    await expect(status(page)).toHaveText(/^Vergleich Brett und Bild,/);
    expect(await pieces.boundingBox()).toEqual(place);
    await largeLettersFit(page);
  });
});
