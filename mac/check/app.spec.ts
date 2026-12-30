import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import german from '../../src/i18n/de/placement';
import home from '../../src/i18n/en/home';
import offline from '../../src/i18n/en/offline';
import english from '../../src/i18n/en/placement';
import reminder from '../../src/i18n/en/reminder';
import { expect, folder, shipped, test } from './app';

test('nobody at this Mac notices the check', async ({ mac }) => {
  const app = await mac.start();
  await app.shows(english.question);
  const { active, alpha } = await app.look();
  expect({ active, alpha }).toEqual({ active: false, alpha: 0 });
});

test('everything is inside the app, and nothing of the Mac it was built on', () => {
  const about = execFileSync(
    'plutil',
    ['-convert', 'json', '-o', '-', join(shipped, 'Contents/Info.plist')],
    { encoding: 'utf8' },
  );
  expect(JSON.parse(about)).toMatchObject({
    CFBundleName: 'Freibauer',
    CFBundleIdentifier: 'io.github.zacdet.freibauer',
    CFBundleLocalizations: ['en', 'de'],
    LSMinimumSystemVersion: '14.4',
  });
  execFileSync('codesign', ['--verify', '--strict', shipped]);

  const icons = join(mkdtempSync(join(folder, 'icon-')), 'Freibauer.iconset');
  const icon = join(shipped, 'Contents/Resources/Freibauer.icns');
  execFileSync('iconutil', ['--convert', 'iconset', icon, '--output', icons]);
  expect(readdirSync(icons)).toHaveLength(10);

  const files = readdirSync(shipped, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => join(file.parentPath, file.name));
  expect(files).toContain(join(shipped, 'Contents/Resources/web/index.html'));
  const traces = files.filter((file) => {
    const content = readFileSync(file, 'latin1');
    return content.includes(homedir()) || content.includes(process.cwd());
  });
  expect(traces).toEqual([]);

  // What the page wants from outside, the other tests notice. They would hardly notice what the
  // program around it wants, so it must not use anything that is made for that. `Data(contentsOf:)`
  // could load from outside as well, but the program needs it for its files.
  const program = join(shipped, 'Contents/MacOS/Freibauer');
  const used = execFileSync('nm', ['-u', program], { encoding: 'utf8' }).split('\n');
  expect(used).toContain('_OBJC_CLASS_$_WKWebView');
  const network = /URLSession|URLConnection|Network|_nw_|NSStream|socket/i;
  expect(used.filter((name) => network.test(name))).toEqual([]);
});

for (const [language, { question }, entries] of [
  [
    'en-GB',
    english,
    [
      ...['About Freibauer', 'Quit Freibauer ⌘q', 'Close ⌘w', 'Copy ⌘c', 'Enter Full Screen'],
      ...['Read In Games …', 'Save Progress …', 'Read In Progress …'],
      ...['Start ⌘1', 'Practise ⌘2', 'Play ⌘3', 'Analyse ⌘4', 'Profile ⌘5', 'Back ⌘['],
      ...['Your Move', 'Hint', 'Show Solution', 'Take Back', 'Resign'],
      ...['To the Start', 'One Move Back', 'One Move Forward', 'To the End', 'Flip Board'],
      ...['Set Up Position …', 'Open Screenshot …', 'Start Over'],
    ],
  ],
  [
    'de-DE',
    german,
    [
      ...['Über Freibauer', 'Freibauer beenden ⌘q', 'Schließen ⌘w', 'Kopieren ⌘c', 'Vollbildmodus'],
      ...['Partien einlesen …', 'Fortschritt sichern …', 'Fortschritt einlesen …'],
      ...['Start ⌘1', 'Üben ⌘2', 'Spielen ⌘3', 'Analysieren ⌘4', 'Profil ⌘5', 'Zurück ⌘['],
      ...['Dein Zug', 'Tipp', 'Lösung zeigen', 'Zurücknehmen', 'Aufgeben'],
      ...['Zum Anfang', 'Einen Zug zurück', 'Einen Zug vor', 'Zum Ende', 'Brett drehen'],
      ...['Stellung aufbauen …', 'Screenshot öffnen …', 'Neu anfangen'],
    ],
  ],
] as const) {
  test(`on a Mac that speaks ${language}, so do the page and the menu`, async ({ mac }) => {
    const app = await mac.start({ language });
    await app.shows(question);
    const { menu, dead } = await app.look();
    expect(menu).toEqual(expect.arrayContaining([...entries]));
    expect(dead).toEqual([]);
  });
}

test('the page keeps the language that the player has chosen, and the menu that of the Mac', async ({
  mac,
}) => {
  const before = await mac.start();
  await before.speak('Deutsch');
  await before.shows(german.question);
  await before.quit();

  const after = await mac.start();
  await after.shows(german.question);
  const { menu } = await after.look();
  expect(menu).toEqual(expect.arrayContaining(['About Freibauer', 'Quit Freibauer ⌘q']));
});

test('the window opens where it was', async ({ mac }) => {
  const before = await mac.start();
  const other = '{{120, 140}, {640, 720}}';
  expect((await before.look()).frame).not.toBe(other);
  await before.move(other);
  await before.quit();
  expect((await (await mac.start()).look()).frame).toBe(other);
});

test('a small marker of the page lasts, even if the player quits at once', async ({ mac }) => {
  const before = await mac.start();
  await before.evaluate(() => localStorage.setItem('freibauer.marker', 'still there'));
  // While the Mac is busy, the process that writes it to the disk waits for its turn.
  const writer = before.process('Networking');
  process.kill(writer, 'SIGSTOP');
  const quit = before.quit();
  await wait(300);
  if (before.isOpen) process.kill(writer, 'SIGCONT');
  await quit;

  const after = await mac.start();
  expect(await after.evaluate(() => localStorage.getItem('freibauer.marker'))).toBe('still there');
});

test('a worker gets WebAssembly from the app, but nothing from outside', async ({ mac }) => {
  const app = await mac.start();
  const load = (address: string) =>
    app.evaluate(
      (address) =>
        new Promise((resolve) => {
          const worker = new Worker(`check/worker.js#${address}`);
          worker.onmessage = ({ data }) => resolve(data);
          worker.onerror = ({ message }) => resolve(`failed: ${message}`);
        }),
      address,
    );
  expect(await load('nothing.wasm')).toBe('ready');
  // The page does not get to know what its workers try. But nothing arrives at the check.
  expect(await load('https://example.org/')).toContain('TypeError');
});

test('the app says nothing that is only true in a browser', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.click('Solve a puzzle');
  await app.solvePuzzle();
  await app.goTo('start');
  // By now, the page has had a look at the progress. In a browser, these would come soon after.
  await app.shows(home.test);
  await wait(1_000);
  const text = await app.evaluate(() => document.body.innerText);
  for (const saying of [...Object.values(reminder), ...Object.values(offline)]) {
    expect(text).not.toContain(saying);
  }
});

test('a click with a key opens no second window, so the tab of the analysis board leaves it alone then as well', async ({
  mac,
}) => {
  const app = await mac.openStartPage();
  // The click that leads there comes later than what the test does right after it.
  await app.shows('Sources');
  const address = '#analysis/4k3/4p3/8/8/8/8/4P3/4K3_w_-_-_0_1';
  await app.evaluate((address) => void (location.hash = address), address);
  await app.shows('Set up position');
  for (const key of ['metaKey', 'shiftKey'] as const) {
    await app.evaluate((key) => {
      const tab = document.querySelector('nav [aria-current]')!;
      tab.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, [key]: true }));
    }, key);
    await wait(200);
    expect(await app.evaluate(() => location.hash)).toBe(address);
  }
});

test('links to websites open in the browser', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.click('Sources');
  await app.click('Lichess puzzle database');
  await expect.poll(() => app.links).toEqual(['https://database.lichess.org/#puzzles']);
  await app.shows('Lichess puzzle database');
});

test('the licences of what the app contains are inside the app', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.click('Sources');
  await app.shows('Text of the licence');
  await app.evaluate(() => {
    for (const details of document.querySelectorAll('details')) details.open = true;
  });
  // The first was collected with others when the app was built, the second is a file, and the third
  // is so short that the build has put it into the program.
  await app.shows('Version 3, 29 June 2007');
  await app.shows('Version 2, June 1991');
  await app.shows('Copyright (c) 2026 neilgd');
});

test('whatever wants to leave this Mac is noticed', async ({ mac }) => {
  const app = await mac.start();
  const address = 'https://example.org/';
  const ways: Record<string, (address: string) => unknown> = {
    fetch: (address) => fetch(address).catch(() => {}),
    picture: (address) => void (new Image().src = address),
    page: (address) => void (location.href = address),
  };
  for (const [way, leave] of Object.entries(ways)) {
    await app.evaluate(leave, address);
    await expect.poll(() => mac.requests, way).toEqual([address]);
    mac.requests.length = 0;
  }
  // Nothing holds this one back but the line to the outside.
  await app.evaluateApart((address) => fetch(address).catch(() => {}), address);
  await expect.poll(() => mac.requests).toEqual(['CONNECT example.org:443 HTTP/1.1']);
  mac.requests.length = 0;
  await app.shows(english.question);
});
