import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { file as engine } from '../scripts/engine-file';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });

const gpl2 = ['Version 2, June 1991', 'use the GNU Lesser General Public License instead'];
const gpl3 = ['Version 3, 29 June 2007', 'why-not-lgpl.html'];
const mit = ['Permission is hereby granted, free of charge', 'DEALINGS IN THE SOFTWARE'];

/** What the app contains of others, who made it, and how their licence begins and ends. */
const works = [
  {
    name: 'chess-position-analysis-results',
    by: 'neilgd, Liwia Jarocka, Michalina Rudzińska, Margarita Voyska, Vlad Ghita, Fiddler, MIT',
    text: ['Copyright (c) 2026 neilgd', ...mit],
  },
  { name: '@lichess-org/chessground', by: 'Lichess, GPL-3.0-or-later', text: gpl3 },
  { name: 'Cburnett', by: 'Colin M.L. Burnett, GPL-2.0-or-later', text: gpl2 },
  { name: 'chessops', by: 'Niklas Fiekas, GPL-3.0-or-later', text: gpl3 },
  { name: '@badrap/result', by: 'Badrap, MIT', text: ['Copyright (c) 2018 Badrap Oy', ...mit] },
  {
    name: 'stockfish',
    by: 'Nathan Rugg, Chess.com, T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors, GPL-3.0',
    text: gpl3,
  },
  {
    name: 'scalachess',
    by: 'Thibault Duplessis, MIT',
    text: ['Copyright (c) 2012-2014 Thibault Duplessis', ...mit],
  },
  {
    name: 'svelte',
    by: 'Svelte Contributors, MIT',
    text: ['Copyright (c) 2016-2026 [Svelte Contributors]', ...mit],
  },
  {
    name: 'vite',
    by: 'VoidZero, Vite contributors, MIT',
    text: ['Copyright (c) 2019-present, VoidZero Inc. and Vite contributors', ...mit],
  },
];

test('the page of sources opens the licence of everything the app contains', async ({ page }) => {
  await page.goto('./#sources');
  // Vite has collected them while it built the app. So whatever comes in later is asked for here.
  const response = await page.request.get('./licenses.json');
  const packages: { name: string }[] = await response.json();
  const names = works.map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(packages.map(({ name }) => name)));

  const label = 'Text of the licence';
  const entries = page.getByRole('definition').filter({ hasText: label });
  await expect(entries).toHaveCount(works.length);
  for (const { name, by, text } of works) {
    const entry = entries.filter({ has: page.getByRole('link', { name, exact: true }) });
    await expect(entry).toContainText(by);
    await entry.getByText(label).click();
    for (const part of text) await expect(entry).toContainText(part);
  }
});

test('the engine says when and how it was changed, as its licence demands', async ({ page }) => {
  const file = readdirSync('dist-e2e/assets').find((name) => /^stockfish.*\.js$/.test(name));
  const text = await (await page.request.get(`./assets/${file}`)).text();
  const original = readFileSync(engine, 'utf8');
  expect(text.endsWith(original)).toBe(true);
  const [notice, change] = text.slice(0, -original.length).split(' */\n');
  const says = /^\/\*\n \* Changed for Freibauer on \d{4}-\d\d-\d\d: the two lines below/;
  expect(notice).toMatch(says);
  expect(change).toMatch(/^.+\n.+\n$/);
});
