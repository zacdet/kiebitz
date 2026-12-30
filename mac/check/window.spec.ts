import { setTimeout as wait } from 'node:timers/promises';
import analysis from '../../src/i18n/en/analysis';
import exercise from '../../src/i18n/en/exercise';
import setUp from '../../src/i18n/en/setup';
import { expect, test, type App } from './app';

/** The page in a window of this size, as soon as the program knows about it. */
async function resize(app: App, width: number, height: number): Promise<void> {
  await app.move(`{{0, 0}, {${width}, ${height}}}`);
  await expect.poll(() => app.evaluate(() => [innerWidth, innerHeight])).toEqual([width, height]);
  await expect.poll(() => app.whoGets([{ x: width / 2, y: 100 }])).toEqual(['page']);
  await wait(200);
}

/** All that stands in the bar at the top: its buttons, and the counter of a round. */
const inBar = (app: App) =>
  app.evaluate(() => {
    const header = document.querySelector('header')!;
    const { height } = header.getBoundingClientRect();
    const boxes = [...header.querySelectorAll('a, button, .end > span')].map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return {
        name: element.textContent.trim(),
        isText: element.matches('span'),
        x,
        y,
        width,
        height,
      };
    });
    return { height, boxes: boxes.filter(({ y }) => y < height).sort((a, b) => a.x - b.x) };
  });

const middleOf = (box: { x: number; y: number; width: number; height: number }) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

for (const language of ['en', 'de']) {
  for (const [where, address, arrows] of [
    ['on the start page', '#start', 0],
    ['with an arrow and a counter', '#mixed', 1],
  ] as const) {
    test(`clicks into the bar get where they belong, ${where}, in ${language}`, async ({ mac }) => {
      const app = await mac.start({ language });
      await app.evaluate((address) => void (location.hash = address), address);
      await expect
        .poll(() => app.evaluate(() => document.querySelectorAll('.end > span').length))
        .toBe(arrows);
      for (const width of [360, 599, 600, 800, 1470]) {
        await resize(app, width, 700);
        const { height, boxes } = await inBar(app);
        // The tabs are only up there if they have room.
        expect(boxes, `${width}`).toHaveLength((width < 600 ? 1 : 6) + 2 * arrows);
        const buttons = boxes.filter(({ isText }) => !isText);
        const found = await app.whoGets(buttons.map(middleOf));
        expect(found, `${width}`).toEqual(buttons.map(() => 'page'));

        const ofWindow = (await app.windowButtons()).map(([x, y, width, height]) => ({
          ...{ name: 'window', isText: false },
          ...{ x: x!, y: y!, width: width!, height: height! },
        }));
        expect(await app.whoGets(ofWindow.map(middleOf))).toEqual(
          ofWindow.map(() => 'button of the window'),
        );
        for (const { y, height: high } of ofWindow) expect(y + high / 2).toBe(height / 2);

        // Nothing covers anything else, and between any two of them the bar is free.
        const all = [...ofWindow, ...boxes];
        const free: { x: number; y: number }[] = [];
        for (const [i, box] of all.entries()) {
          const end = box.x + box.width;
          const next = all[i + 1]?.x ?? width;
          expect(end, `${width}: ${box.name}, ${all[i + 1]?.name}`).toBeLessThanOrEqual(next);
          if (next - end >= 8) free.push({ x: (end + next) / 2, y: height / 2 });
        }
        expect(free.length).toBeGreaterThan(1);
        expect(await app.whoGets(free), `${width}`).toEqual(free.map(() => 'title bar'));
      }
    });
  }
}

for (const [setting, move] of [
  ['Maximize', 'zooms'],
  ['Minimize', 'goes to the Dock'],
  ['None', undefined],
] as const) {
  test(`the bar moves the window, and with “${setting}” a double click does the same as anywhere`, async ({
    mac,
  }) => {
    const app = await mac.openStartPage();
    const start = await mac.start({ onDoubleClick: setting });
    await start.goTo('start');
    await app.crash();
    await resize(start, 800, 700);
    const free = { x: 150, y: 20 };
    await start.press(free);
    await expect.poll(() => start.moves).toEqual(['follows the mouse']);
    await start.press(free, 2);
    await start.look();
    expect(start.moves).toEqual(['follows the mouse', ...(move ? [move] : [])]);
  });
}

test('in full screen, the bar leaves no room for the buttons of the window', async ({ mac }) => {
  const app = await mac.openStartPage();
  const first = () =>
    app.evaluate(() => parseFloat(getComputedStyle(document.querySelector('header')!).paddingLeft));
  expect(await first()).toBe(92);
  await app.fillScreen(true);
  await expect.poll(first).toBe(16);
  expect(await app.whoGets([{ x: 150, y: 20 }])).toEqual(['page']);
  await app.fillScreen(false);
  await expect.poll(first).toBe(92);
  expect(await app.whoGets([{ x: 150, y: 20 }])).toEqual(['title bar']);
});

test('the tabs are paler as long as somebody works in another window', async ({ mac }) => {
  const app = await mac.openStartPage();
  const colours = () =>
    app.evaluate(() => [
      ...new Set([...document.querySelectorAll('nav a')].map((a) => getComputedStyle(a).color)),
    ]);
  const behind = await colours();
  await app.focus();
  await expect.poll(colours).not.toEqual(behind);
});

test('the first window is as large as before, and called like its page', async ({ mac }) => {
  const app = await mac.start();
  expect((await app.look()).frame).toMatch(/\{800, 992\}\}$/);
  await expect.poll(async () => (await app.look()).title).toBe('Placement test');
  await app.goTo('profile');
  await expect.poll(async () => (await app.look()).title).toBe('Profile');
  await app.click('Sources');
  await expect.poll(async () => (await app.look()).title).toBe('Sources');
  await app.speak('Deutsch');
  await expect.poll(async () => (await app.look()).title).toBe('Quellen');
});

const everywhere = [
  ...['Read In Games …', 'Save Progress …', 'Read In Progress …'],
  ...['Start', 'Practise', 'Play', 'Analyse', 'Profile'],
];
const wayBack = ['To the Start', 'One Move Back'];
const wayOn = ['One Move Forward', 'To the End'];
const address = (app: App) => app.evaluate(() => location.hash);
const ticked = async (app: App) => (await app.look()).ticked;

test('the menu leads to the tabs, back and to the pages for files', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.isReadyFor(...everywhere);
  const tabs = [
    ['1', 'Start', '#start'],
    ['2', 'Practise', '#practice'],
    ['3', 'Play', '#play'],
    ['4', 'Analyse', '#analysis'],
    ['5', 'Profile', '#profile'],
  ] as const;
  for (const [, entry, page] of tabs) {
    await app.choose(entry);
    await expect.poll(() => address(app)).toBe(page);
    await expect.poll(() => ticked(app)).toEqual([entry]);
  }
  for (const [key, entry, page] of tabs) {
    await app.pressKey(key);
    await expect.poll(() => address(app)).toBe(page);
    await expect.poll(() => ticked(app)).toEqual([entry]);
  }
  for (const [entry, page, tab] of [
    ['Read In Games …', '#read-in', 'Play'],
    ['Save Progress …', '#progress', 'Profile'],
    ['Read In Progress …', '#progress', 'Profile'],
  ] as const) {
    for (const back of [() => app.choose('Back'), () => app.pressKey('[')]) {
      await app.choose(entry);
      await expect.poll(() => address(app)).toBe(page);
      await expect.poll(() => ticked(app)).toEqual([tab]);
      await app.isReadyFor(...everywhere, 'Back');
      const before = await app.evaluate(() => history.length);
      await back();
      await expect.poll(() => address(app)).toBe(tab === 'Play' ? '#play' : '#profile');
      // It has gone one step and not two.
      expect(await app.evaluate(() => history.length)).toBe(before + 1);
    }
  }
});

test('the menu does what the buttons of a puzzle do', async ({ mac }) => {
  const app = await mac.start();
  await app.evaluate(() => void (location.hash = '#puzzle'));
  await app.shows('Find the best move for ');
  await app.isReadyFor(...everywhere, 'Back', 'Flip Board');
  const first = () => app.evaluate(() => document.querySelector('cg-board piece')!.className);
  const turned = () => app.evaluate(() => document.querySelector('.orientation-black') !== null);
  const before = await turned();
  await app.choose('Flip Board');
  await expect.poll(turned).toBe(!before);
  await app.choose('Flip Board');
  await expect.poll(turned).toBe(before);
  expect(await first()).toBeTruthy();

  await app.failPuzzle();
  const asks = ['Your Move', 'Hint', 'Show Solution'];
  await app.isReadyFor(...everywhere, 'Back', 'Flip Board', ...asks);
  await app.choose('Your Move');
  await expect.poll(() => app.has(exercise.findBetter)).toBe(false);
  await app.shows(exercise.findBetter);
  await app.isReadyFor(...everywhere, 'Back', 'Flip Board', ...asks);
  await app.choose('Hint');
  await app.isReadyFor(...everywhere, 'Back', 'Flip Board', 'Your Move', 'Show Solution');
  await app.choose('Show Solution');
  await expect.poll(() => app.has(exercise.reveal)).toBe(true);
  await expect.poll(async () => (await app.look()).ready).toContain('To the Start');
});

test('the menu knows nothing of the puzzle behind an example', async ({ mac }) => {
  const app = await mac.start();
  await app.evaluate(() => void (location.hash = '#practice/noHint'));
  await app.shows('Skip');
  await expect.poll(async () => (await app.look()).ready).toContain('One Move Forward');
  expect((await app.look()).ready).not.toContain('Flip Board');
});

test('the menu does what the buttons of a game do', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.goTo('play');
  await app.click('Opponent 1');
  await app.click('White');
  await app.click('Play normally');
  await app.isReadyFor(...everywhere, 'Back', 'Resign');
  const player = app.playerOf('white');
  await player.move('e2', 'e4');
  await app.isReadyFor(...everywhere, 'Back', 'Resign', 'Take Back');
  await app.shows('Your move');
  await app.choose('Take Back');
  await player.sees('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
  await app.isReadyFor(...everywhere, 'Back', 'Resign');
  await app.choose('Resign');
  // It asks first, as the button does. The menu has no answer to that.
  await app.shows('Yes, resign');
  await app.isReadyFor(...everywhere, 'Back');
});

test('the menu does what the buttons of the analysis board do', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.choose('Analyse');
  const always = [...everywhere, 'Flip Board', 'Set Up Position …', 'Start Over'];
  await app.isReadyFor(...always, 'Open Screenshot …');
  await app.choose('Open Screenshot …');
  await expect.poll(() => app.dialogs).toEqual(['open']);

  const player = app.playerOf('white');
  await player.move('e2', 'e4');
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const moved = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR';
  await app.isReadyFor(...always, ...wayBack);
  for (const [back, on] of [
    ['To the Start', 'To the End'],
    ['One Move Back', 'One Move Forward'],
  ] as const) {
    await player.sees(moved);
    await app.choose(back);
    await player.sees(start);
    await app.isReadyFor(...always, ...wayOn);
    await app.choose(on);
  }
  await player.sees(moved);
  // The tab leaves everything as it is.
  await app.choose('Analyse');
  await player.sees(moved);

  await app.choose('Set Up Position …');
  await app.shows(setUp.howTo);
  await app.isReadyFor(...everywhere, 'Back', 'Flip Board');
  // From here, it leads back to the board.
  await app.choose('Analyse');
  await player.sees(moved);
  await app.choose('Start Over');
  await player.sees(start);
  await app.shows(analysis.noMoves.split('.')[0]!);
});

test('while the app asks something, everything of its own in the menu is grey', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.evaluate(() => void (location.hash = '#analysis/4k3/P7/8/8/8/8/8/4K3_w_-_-_0_1'));
  await app.shows('Set up position');
  await app.playerOf('white').move('a7', 'a8');
  await app.isReadyFor();
  await app.click('Queen');
  await expect.poll(async () => (await app.look()).ready).toContain('Start');

  await app.hesitate();
  await app.choose('Save Progress …');
  await app.click('Save as a file');
  await expect.poll(async () => (await app.look()).dialog).toBe(true);
  await app.isReadyFor();
  await expect(app.choose('Start')).rejects.toThrow();
});

test('after a crash of the page, the menu still works', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.crashPage();
  await app.isReadyFor(...everywhere);
  await app.choose('Profile');
  await expect.poll(() => address(app)).toBe('#profile');
});
