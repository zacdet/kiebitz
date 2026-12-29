import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { KeptEntry } from '../../src/game/entry';
import texts from '../../src/i18n/en/progress';
import { toFile } from '../../src/progress/file';
import type { Request } from '../../src/progress/mac-shell';
import { byId, checks } from '../../src/progress/storage.checks';
import { longGames } from '../../e2e/support/game';
import { solveOwnPuzzle } from '../../e2e/support/own-puzzles';
import { readIn, save } from '../../e2e/support/progress';
import { expect, test, type App, type Mac } from './app';

test('what was solved is still there after a restart', async ({ mac }) => {
  const before = await mac.start();
  await before.toProfile();
  await before.shows('Solved today: 0');
  await before.click('Freibauer');
  await before.click('Solve a puzzle');
  await before.solvePuzzle();
  await before.quit();

  const after = await mac.start();
  await after.toProfile();
  await after.shows('Solved today: 1');
  await after.shows('In total: 1');
});

test('if the app is open twice, both count together', async ({ mac }) => {
  const [first, second] = [await mac.openStartPage(), await mac.openStartPage()];
  for (const app of [first, second]) {
    await app.click('Solve a puzzle');
    await app.solvePuzzle();
    await app.toProfile();
  }
  await second.shows('In total: 2');
  await first.click('In total: ');
  await first.shows('In total: 2');
});

test('the file does what every storage has to do', async ({ mac }) => {
  const app = await mac.start();
  await app.open('check/storage.html');
  const outcomes = await app.evaluate(async () => {
    while (!('outcomes' in window)) await new Promise((resolve) => setTimeout(resolve, 10));
    return window.outcomes;
  });
  const names = Object.keys(checks);
  expect(outcomes).toEqual(Object.fromEntries(names.map((name) => [name, 'passed'])));
  console.log(`    ${names.length} checks passed`);
});

test('the app hands out as much of a file as the page asks for', async ({ mac }) => {
  const app = await mac.start();
  const pieces = await app.evaluate(async () => {
    const { freibauer } = window.webkit.messageHandlers;
    const file = 'digits';
    await freibauer.postMessage({ do: 'append', file, text: '0123456789' });
    const read = (from: number, count?: number) =>
      freibauer.postMessage({ do: 'read', file, from, count });
    const pieces = [];
    for (const from of [0, 4, 8, 10, 11]) pieces.push(await read(from, 4));
    return [...pieces, await read(4)];
  });
  expect(pieces).toEqual(['0123', '4567', '89', '', null, '456789']);
});

test('the app finds a line with one of these texts, however long it is', async ({ mac }) => {
  // The app takes so many bytes of the file at a time.
  const piece = 64 * 1024;
  const lines = [
    '.'.repeat(piece - 3),
    'red, and this piece ends inside the word',
    'green',
    `${'.'.repeat(3 * piece)} blue, after several pieces`,
    'yellow',
    'greek, but green as well',
    'gree',
    'red, and no line break comes after it',
  ];
  mkdirSync(mac.dataFolder, { recursive: true });
  writeFileSync(join(mac.dataFolder, 'colours'), lines.join('\n'));
  const app = await mac.start();
  const found = await app.evaluate(async () => {
    const { freibauer } = window.webkit.messageHandlers;
    const find = (file: string, ...texts: string[]) =>
      freibauer.postMessage({ do: 'find', file, texts });
    return [
      await find('colours', 'red', 'blue'),
      // Texts that begin alike, as the ids of games do
      await find('colours', 'green', 'grey'),
      await find('colours', 'black'),
      await find('nowhere', 'red'),
    ];
  });
  const those = (...places: number[]) => places.map((place) => `${lines[place]}\n`).join('');
  expect(found).toEqual([those(1, 3, 7), those(2, 5), '', '']);
});

test('a file moves progress from the browser to the Mac app and back', async ({
  mac,
  page,
  website,
}) => {
  await page.goto(`${website}#start`);
  await page.getByRole('link', { name: 'Solve a puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await solveOwnPuzzle(page);
  await page.getByRole('link', { name: 'Freibauer' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await page.getByRole('link', { name: 'In total: 2' }).click();
  const file = join(mac.home, 'from the browser.json');
  writeFileSync(file, (await save(page)).content);

  const app = await mac.start();
  await app.toProfile();
  await app.click('In total: 0');
  await app.shows('Your results and games are kept in files on this Mac.');
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows('New results: 2');
  await app.shows('In total: 2');
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows('Nothing new in this file');
  await app.shows('In total: 2');

  await app.click('Freibauer');
  await app.click('Solve a puzzle');
  await app.solvePuzzle();
  await app.toProfile();
  await app.click('In total: 3');
  const back = join(mac.home, 'from the Mac.json');
  await app.pickNext(back);
  await app.click('Save as a file');
  await expect.poll(() => existsSync(back)).toBe(true);
  const name = expect.stringMatching(/^save as freibauer-\d{4}-\d\d-\d\d\.json$/);
  await expect.poll(() => app.dialogs).toEqual(['open', 'open', name]);

  await readIn(page, readFileSync(back, 'utf8'));
  await expect(page.getByRole('status')).toHaveText('New results: 1');
  await expect(page.getByText('In total: 3')).toBeVisible();
});

test('a file comes in and goes out again with every letter in it', async ({ mac }) => {
  const games = longGames(30);
  // Only a newer version of the app knows such an entry.
  const note = { ...games[1]!, id: 'n1', kind: 'note', text: 'Dvořák über „♞f3“ 😀' };
  const entries = [...games, note];
  const [file, again] = ['first.json', 'again.json'].map((name) => join(mac.home, name));
  writeFileSync(file!, toFile([], entries));

  const app = await mac.start();
  await app.toProgress();
  await app.pickNext(file!);
  await app.click('Read in a file');
  await app.shows('New or continued games: 30');
  await app.pickNext(again!);
  await app.click('Save as a file');
  await expect.poll(() => existsSync(again!)).toBe(true);
  const saved = JSON.parse(readFileSync(again!, 'utf8'));
  expect(saved.entries.toSorted(byId)).toEqual(entries.toSorted(byId));
});

test('if a file cannot be saved as a whole, the one from before stays', async ({ mac }) => {
  const folder = mkdtempSync(join(mac.home, 'files-'));
  const file = join(folder, 'progress.json');
  writeFileSync(file, 'from before');
  const count = keepGames(mac);

  const app = await mac.start();
  await app.toProgress();
  await app.evaluate(() => {
    const { freibauer } = window.webkit.messageHandlers;
    const post = freibauer.postMessage.bind(freibauer);
    freibauer.postMessage = async (request: Request) => {
      if (request.do === 'read' && request.from > 0 && !('works' in window)) throw new Error();
      return post(request);
    };
    // Otherwise WebKit may forget about it.
    Object.assign(window, { freibauer });
  });
  await app.pickNext(file);
  await app.click('Save as a file');
  await app.shows(texts.error);
  expect(readFileSync(file, 'utf8')).toBe('from before');
  await app.evaluate(() => void Object.assign(window, { works: true }));
  await app.pickNext(file);
  await app.click('Save as a file');
  await expect.poll(() => readFileSync(file, 'utf8')).not.toBe('from before');
  expect(JSON.parse(readFileSync(file, 'utf8')).entries).toHaveLength(count);
  expect(readdirSync(folder)).toEqual(['progress.json']);
});

test('a file for another disk needs no room on the one of the Mac', async ({ mac }) => {
  const image = join(mac.home, 'stick.dmg');
  const stick = mkdtempSync(join(mac.home, 'stick-'));
  // Most sticks are like this. On other disks, nobody may see what is there in the meantime.
  execFileSync('hdiutil', ['create', '-quiet', '-size', '16m', '-fs', 'ExFAT', image]);
  execFileSync('hdiutil', ['attach', '-quiet', '-nobrowse', '-mountpoint', stick, image]);
  try {
    const file = join(stick, 'progress.json');
    // Beside each of them, the system puts what such a disk has no place for.
    const onStick = () =>
      readdirSync(stick, { recursive: true, encoding: 'utf8' }).filter(
        (name) => /Freibauer|progress/.test(name) && !name.includes('._'),
      );
    const count = keepGames(mac);
    const app = await mac.start();
    await app.toProgress();
    await app.evaluate(slowDown, 'games.jsonl', 0);
    await app.pickNext(file);
    await app.click('Save as a file');
    // A folder with the first part of the file in it
    await expect.poll(onStick).toHaveLength(2);
    expect(existsSync(file)).toBe(false);
    await app.quit();
    expect(onStick()).toEqual(['progress.json']);
    expect(JSON.parse(readFileSync(file, 'utf8')).entries).toHaveLength(count);
  } finally {
    execFileSync('hdiutil', ['detach', '-quiet', '-force', stick]);
  }
});

test('whoever closes a dialog again changes nothing', async ({ mac }) => {
  const app = await mac.start();
  await app.toProfile();
  await app.click('In total: 0');
  await app.click('Save as a file');
  await app.click('Read in a file');
  await expect.poll(() => app.dialogs).toEqual([expect.stringContaining('save as'), 'open']);
  await app.shows('In total: 0');
  const status = () => document.querySelector('[role=status]')!.textContent;
  expect(await app.evaluate(status)).toBe('');
});

test('if the page crashes behind a dialog, the dialog closes as well', async ({ mac }) => {
  const app = await mac.start();
  await app.toProgress();
  await app.hesitate();
  for (const button of ['Save as a file', 'Read in a file']) {
    await app.click(button);
    const isOpen = async () => (await app.look()).dialog;
    await expect.poll(isOpen).toBe(true);
    await app.crashPage();
    await expect.poll(isOpen).toBe(false);
  }
});

test('whoever quits while a file is being saved still gets all of it', async ({ mac }) => {
  const file = join(mac.home, 'progress.json');
  const count = keepGames(mac);
  const app = await mac.start();
  await app.toProgress();
  // The app does not wait that long for a page that hangs.
  await app.evaluate(slowDown, 'games.jsonl', 500);
  await app.pickNext(file);
  await app.click('Save as a file');
  await expect.poll(() => app.dialogs).toHaveLength(1);
  expect(existsSync(file)).toBe(false);
  await app.quit();
  expect(JSON.parse(readFileSync(file, 'utf8')).entries).toHaveLength(count);
});

test('whoever quits while a file is being read in still gets all of it', async ({ mac }) => {
  // It takes ten of these to write them all. The app does not wait that long for a page that hangs.
  const slowly = (app: App) => app.evaluate(slowDown, 'games.jsonl', 500);
  await readInAndQuit(mac, longGames(20), slowly);
});

test('the same goes for a very large file', async ({ mac }) => {
  // To go through a hundred megabytes takes the page longer than the app waits for one that hangs.
  // This file is smaller, but every timer of the page takes a second instead.
  const slowly = (app: App) =>
    app.evaluate(() => {
      const { setTimeout } = window;
      const later = (goOn: () => void, time = 0) => setTimeout(goOn, Math.max(time, 1000));
      Object.assign(window, { setTimeout: later });
    });
  await readInAndQuit(mac, longGames(150, { areEvaluated: true }), slowly);
});

test('WebKit clears away again and again while the app goes through a large file', async ({
  mac,
}) => {
  const file = join(mac.home, 'progress.json');
  // With only 150 games, WebKit sometimes keeps up even without the help of the app.
  writeFileSync(file, toFile([], longGames(500, { areEvaluated: true, haveStopped: true })));
  const app = await mac.start();
  await app.focus();
  await app.toProgress();
  await app.evaluate(watchClearing);
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows('New or continued games: 500');
  const { mostRests } = await app.evaluate(() => (window as unknown as Watching).watched);
  expect(mostRests).toBeGreaterThan(0);
  // Two if everything goes as planned, and one more in case WebKit is late.
  expect(mostRests).toBeLessThan(4);
});

for (const end of ['quit', 'close'] as const) {
  test(`what is not written yet is there after the player says “${end}”`, async ({ mac }) => {
    const before = await mac.openStartPage();
    await before.click('Solve a puzzle');
    await before.evaluate(slowDown, 'progress.jsonl', 0);
    await before.solvePuzzle();
    await before.quit(end);
    const after = await mac.start();
    await after.toProfile();
    await after.shows('In total: 1');
  });
}

for (const way of ['quit', '⌘Q', 'close'] as const) {
  test(`a page that hangs does not keep the player from quitting with “${way}”`, async ({
    mac,
  }) => {
    const app = await mac.start();
    void app.evaluate(() => {
      for (;;);
    });
    const asked = Date.now();
    await app.quit(way);
    expect(Date.now() - asked).toBeLessThan(5_000);
  });
}

/** Quits while the app reads in a file with these entries. All of them have to be there then. */
async function readInAndQuit(
  mac: Mac,
  entries: KeptEntry[],
  slowDown: (app: App) => Promise<void>,
): Promise<void> {
  const file = join(mac.home, 'progress.json');
  writeFileSync(file, toFile([], entries));
  const app = await mac.start();
  await app.toProgress();
  await slowDown(app);
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows(texts.reading);
  await app.quit();
  const lines = readFileSync(join(mac.dataFolder, 'games.jsonl'), 'utf8').split('\n');
  const kept = lines.filter(Boolean).flatMap((line) => JSON.parse(line));
  expect(kept.toSorted(byId)).toEqual(entries.toSorted(byId));
}

/** Puts so many games there that the app gets them in several pieces. Says how many entries. */
function keepGames(mac: Mac): number {
  const lines = longGames(30).map((entry) => `\n${JSON.stringify([entry])}\n`);
  mkdirSync(mac.dataFolder, { recursive: true });
  writeFileSync(join(mac.dataFolder, 'games.jsonl'), lines.join(''));
  return lines.length;
}

/**
 * Runs in the page: until the player quits, nothing gets into this file or out of it. From then on,
 * it takes so many milliseconds each time.
 */
function slowDown(file: string, delay: number): void {
  const { freibauer } = window.webkit.messageHandlers;
  const post = freibauer.postMessage.bind(freibauer);
  const beforeQuit = window.beforeQuit!;
  const end = new Promise<void>((begin) => {
    window.beforeQuit = () => {
      begin();
      return beforeQuit();
    };
  });
  freibauer.postMessage = async (request: Request) => {
    if ('file' in request && request.file === file) {
      await end;
      await new Promise((go) => setTimeout(go, delay));
    }
    return post(request);
  };
  // Otherwise WebKit may forget about it.
  Object.assign(window, { freibauer });
}

interface Watching {
  /** The page rests after every megabyte of a file. */
  watched: { mostRests: number };
}

/** Runs in the page: counts how often it rests until WebKit has cleared away, and keeps the most. */
function watchClearing(): void {
  const { freibauer } = window.webkit.messageHandlers;
  const post = freibauer.postMessage.bind(freibauer);
  const watched = { mostRests: 0 };
  let rests = 0;
  freibauer.postMessage = (request: Request) => {
    if (request.do === 'rest') watched.mostRests = Math.max(watched.mostRests, ++rests);
    return post(request);
  };
  const cleared = new FinalizationRegistry(() => {
    rests = 0;
    watch();
  });
  // Nobody holds on to this one, so it goes as soon as WebKit clears away.
  const watch = () => cleared.register({}, undefined);
  watch();
  // The test reads the first one. WebKit may forget about the others if nobody holds on to them.
  Object.assign(window, { watched, freibauer, cleared });
}
