import { globSync, readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { readGame, type ReadableGame } from '../src/game/pgn';
import { inFile } from '../src/game/pgn.test-support';
import { idOf } from '../src/game/read-in';
import { named, pathOf } from '../src/image/screenshots.test-support';
import { toFile } from '../src/progress/file';
import type { Result } from '../src/progress/result';
import { bestMoves, hand, isRead } from './support/analysis';
import { blockEngine, replaceEngine } from './support/engine';
import {
  beginGame,
  bishopLost,
  findingsFor,
  gamesOfEveryKind,
  goodMoves,
  sensible,
  stoppedGame,
} from './support/game';
import { looksRight, tooSmallForFingers, wrongLook } from './support/look';
import { oldLook } from './support/old-look';
import { manyGames } from './support/openings';
import { unclear } from './support/picture';
import { playerAfter } from './support/profile';
import { fillStorage, keep, lastingStorage, readIn, readUnfinishedGame } from './support/progress';
import { chooseGames } from './support/read-in';
import { openGame, reviewedGame, veryLongGame } from './support/review';
import { answer, forTheTest, openFirstPuzzle, openOutcome, servePuzzles } from './support/round';
import {
  arrow,
  hasTab,
  isCalled,
  keyLeadsThroughTabs,
  tabsStay,
  test,
  type Tab,
} from './support/tabs';
import { everythingInReach, putIntoDock } from './support/window';

// This is not about how the board looks, and WebKit takes much longer to draw a large one.
test.use({ deviceScaleFactor: 1 });

/** The pages of all folders. They come from the same files as in the app, so no new one is missing. */
const pages = globSync('src/*/pages.ts').flatMap((file) => {
  const found = [...readFileSync(file, 'utf8').matchAll(/'(#[^']+)':/g)];
  if (found.length === 0) throw new Error(`There are no pages in ${file}`);
  return found.map(([, address]) => address!);
});

/** The tab that each of them belongs to, by the first part of its address. */
const tabs: Record<string, Tab> = {
  '#analysis': 'Analyse',
  '#games': 'Play',
  '#mixed': 'Practise',
  '#play': 'Play',
  '#practice': 'Practise',
  '#profile': 'Profile',
  '#progress': 'Profile',
  '#puzzle': 'Practise',
  '#read-in': 'Play',
  '#sources': 'Profile',
  '#start': 'Start',
  '#test': 'Practise',
};

/** What a new player finds there. It is called as in `support/old-look.ts`, unless it is all of it. */
const atFirst: Record<string, string> = {
  '#mixed': '#mixed, a puzzle',
  '#play': '#play, before a game',
  '#practice/mistakes': '#practice/mistakes, nothing due',
  '#practice/noHint': '#practice/…, a demo',
  '#test': '#test, the question',
};

/** All there is to see. Those files do not know what may follow after a slash. */
const everywhere = [...new Set(['#start', ...pages, '#practice/mistakes', '#practice/noHint'])].map(
  (address): Visit => ({ address, place: atFirst[address] ?? address }),
);

/** A game that was played elsewhere. No name on Chess.com is longer than these. */
const elsewhere = inFile(
  {
    White: 'NobodyHasSuchALongName_25',
    Black: 'NorIsThisOneAnyShorter_25',
    UTCDate: '2026.11.12',
    UTCTime: '18:03:11',
  },
  '1. f3 e5 2. g4 Qh4# 0-1',
);

/** The same once more, and next to it everything that may be wrong with one. */
const gamesFromElsewhere = [
  elsewhere,
  elsewhere.replace('Qh4#', 'Qh5#'),
  elsewhere.replace(' 0-1', ''),
  inFile({ Variant: 'Racing Kings', Date: '2026.11.11' }, '1. Kh3 1/2-1/2'),
  inFile({ FEN: '8/8/8/8/8/8/8/K7 w - - 0 1' }, '1. Kb1 *'),
  elsewhere.replace('2026.11.12', '2026.11.10'),
].join('');

interface Visit {
  address: string;
  /** What there is to see, as in `support/old-look.ts`. */
  place: string;
  /** How a player gets there from the page with this address. */
  goOn?: (page: Page) => Promise<unknown>;
}

/** From now on, the player can ask for something, and go on. */
async function makeMistake(page: Page): Promise<void> {
  await answer(page, () => false);
  await expect(page.getByRole('status')).toHaveText('Find a better move');
}

const beginNormally = (page: Page) => beginGame(page, sensible, 'white');

/** The app has something to say about a move, and why it was wrong. */
async function stopAtBlunder(page: Page): Promise<void> {
  const before = 'e2e4 e7e5 g1f3 b8c6';
  const found = {
    [before]: { cp: 23, moves: 'd2d4 e5d4 f3d4 g8f6 d4c6 b7c6' },
    // The first reply already takes the knight.
    [`${before} f3g5`]: { cp: 593, moves: 'd8g5 b1c3 g5d8 c3d5 d7d6 f1c4 g8f6 d5f6' },
  };
  await replaceEngine(page, goodMoves([before], found), ...findingsFor(before, 'black'));
  const { board, play } = await beginGame(page, sensible, 'white', { halts: true });
  await play(before);
  await board.play('f3g5');
  // The reply stays on the board for a while.
  await expect(page.getByRole('status')).toHaveText('This costs material Find a better move', {
    timeout: 10_000,
  });
}

/** A game in every state that has something else to show or to do */
const inGames: [who: string, goOn: (page: Page) => Promise<unknown>][] = [
  ['in the middle of a game', beginNormally],
  ['whose game has stopped at a blunder', stopAtBlunder],
  [
    'who has seen what would have been better',
    async (page) => {
      await stopAtBlunder(page);
      await page.getByRole('button', { name: 'Show solution' }).click();
      await expect(page.getByRole('button', { name: 'Play on with it' })).toBeVisible();
    },
  ],
  [
    'whose game is over',
    async (page) => {
      await beginNormally(page);
      await page.getByRole('button', { name: 'Resign' }).click();
      await page.getByRole('button', { name: 'Yes, resign' }).click();
      await expect(page.getByRole('button', { name: 'Another game' })).toBeVisible();
    },
  ],
  [
    'without an engine to play against',
    async (page) => {
      await blockEngine(page);
      const { board } = await beginNormally(page);
      await board.play('e2e4');
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    },
  ],
];

/** What is kept of somebody who has just played this exercise. All of it was long ago, so it is due. */
const practised = (exercise: string): Result[] =>
  playerAfter(12).map((result) =>
    result.kind === 'mixed' && result.round === '12'
      ? { ...result, kind: 'exercise', exercise }
      : result,
  );

/** The outcomes of all kinds of rounds, and how a player gets there. */
const outcomes: (Visit & { sees: string; prepare: (page: Page) => Promise<void> })[] = [
  ...[
    { address: '#mixed', place: '#mixed, the outcome', results: playerAfter(12) },
    {
      address: '#practice/noHint',
      place: '#practice/…, the outcome',
      results: practised('noHint'),
    },
    {
      address: '#practice/mistakes',
      place: '#practice/mistakes, the outcome',
      results: practised('mistakes'),
    },
  ].map(({ results, ...visit }) => ({
    ...visit,
    sees: 'of 10 solved',
    prepare: async (page: Page) => {
      await keep(page, results);
      await openOutcome(page, { round: '12', count: 10 }, visit.address);
    },
  })),
  {
    address: '#test',
    place: '#test, the outcome',
    sees: 'of 20 solved',
    prepare: (page) => keep(page, playerAfter(0)),
  },
];

const testPuzzle: Visit = {
  address: '#test',
  place: '#test, a puzzle',
  goOn: (page) => openFirstPuzzle(page, '#test'),
};

/** From the analysis board to the pieces that one can put there */
const setUp = (page: Page) => page.getByRole('button', { name: 'Set up position' }).click();

/** And from there to the question who can still castle */
async function askWhoCastles(page: Page): Promise<void> {
  await setUp(page);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('checkbox')).toHaveCount(4);
}

const paste = async (page: Page, picture: Buffer) => {
  await hand(page, 'paste', picture);
  await isRead(page);
};
const readPicture = (page: Page) => paste(page, readFileSync(pathOf(named('first/light-1'))));

/** What the app may say or ask about a picture instead */
const aboutPictures: Record<string, (page: Page) => Promise<unknown>> = {
  'a picture without a board': (page) => paste(page, readFileSync(pathOf(named('first/none-1')))),
  'a picture with two boards': (page) => paste(page, readFileSync(pathOf(named('first/two-1')))),
  'a picture that is not clear': (page) => paste(page, unclear()),
  'a picture that nothing can read': async (page) => {
    await page.route(/\/recogniser-[^/]*\.bin$/, (route) => route.abort());
    await readPicture(page);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  },
};

interface Visitor {
  name: string;
  prepare?: (page: Page) => Promise<void>;
  visits: Visit[];
  /** What nobody but them sees on the first of these pages. */
  sees: string;
}

const visitors: Visitor[] = [
  { name: 'a new player', visits: everywhere, sees: '20 puzzles show you where you stand.' },
  {
    name: 'a new player who has opened the app from the Dock',
    prepare: putIntoDock,
    // For the start page, e2e/home.spec.ts sees to it.
    visits: [{ address: '#test', place: '#test, the question' }],
    sees: 'Already practised in the browser?',
  },
  {
    name: 'a player who is reminded to save',
    prepare: async (page) => {
      await lastingStorage(page, false);
      await keep(page, playerAfter(12));
    },
    // Only the start page has this reminder.
    visits: [{ address: '#start', place: '#start' }],
    sees: 'Your browser may delete your progress.',
  },
  {
    name: 'a player who has not finished a game yet',
    prepare: readUnfinishedGame,
    // The first of these games is over, and the second one is not.
    visits: [
      { address: '#play', place: '#play, a game' },
      { address: '#games', place: '#games' },
      { address: '#games/g1', place: '#games/…, a review' },
      { address: '#games/g2', place: '#games/…, a game' },
    ],
    sees: 'is not over yet',
  },
  {
    name: 'a player with a blunder to repeat',
    prepare: (page) => keep(page, [], stoppedGame(4, bishopLost)),
    // For all the others, that would be the same.
    visits: [{ address: '#practice/mistakes', place: '#practice/mistakes, a blunder' }],
    sees: 'From your game against opponent 3',
  },
  {
    name: 'a player who takes the test',
    visits: [testPuzzle],
    sees: 'How well do you play, roughly?',
  },
  ...outcomes.map(({ sees, prepare, ...visit }): Visitor => ({
    name: 'a player whose round is over',
    prepare,
    visits: [visit],
    sees,
  })),
  {
    name: 'a player who has made a mistake',
    visits: [{ address: '#puzzle', place: '#puzzle', goOn: makeMistake }],
    sees: 'Find the best move for White',
  },
  {
    name: 'a player who has solved a puzzle',
    visits: [
      {
        address: '#puzzle',
        place: '#puzzle',
        goOn: async (page) => {
          await answer(page, () => true);
          await expect(page.getByRole('button', { name: 'Next puzzle' })).toBeVisible();
        },
      },
    ],
    sees: 'Find the best move for White',
  },
  ...inGames.map(([who, goOn]): Visitor => ({
    name: `a player ${who}`,
    visits: [{ address: '#play', place: '#play, a game', goOn }],
    sees: '1 is very easy, 8 is very strong',
  })),
  {
    name: 'a player who looks back at a long game',
    prepare: (page) => openGame(page, reviewedGame('white')),
    visits: [
      { address: '#games/one', place: '#games/…, a review' },
      { address: '#analysis/game/one/0', place: '#analysis' },
    ],
    sees: 'Your blunders',
  },
  {
    name: 'a player who looks at a blunder again',
    prepare: (page) => openGame(page, veryLongGame()),
    visits: [{ address: '#games/one', place: '#games/…, a review', goOn: chooseBlunder }],
    sees: 'Your blunders',
  },
  {
    name: 'a player with games from elsewhere',
    prepare: async (page) => {
      await page.goto('./#read-in');
      await chooseGames(page, gamesFromElsewhere);
      const first = page.getByRole('listitem').first().getByRole('button').first();
      await first.click();
      await page.getByRole('button', { name: 'NobodyHasSuchALongName_25 White' }).click();
      await page.getByRole('button', { name: 'Open the game' }).click();
      await expect(page.locator('cg-board')).toBeVisible();
      await page.goBack();
      // Several of them at once
      for (const row of ['first', 'last'] as const) {
        await page.getByRole('listitem')[row]().getByRole('button').first().click();
      }
      await expect(page.getByRole('button', { name: 'Open the game' })).toHaveCount(2);
    },
    visits: [
      { address: '#read-in', place: '#read-in' },
      { address: '#games', place: '#games' },
      {
        address: `#games/${idOf(readGame(elsewhere) as ReadableGame)}`,
        place: '#games/…, a review',
      },
    ],
    sees: 'Games in this file: 6',
  },
  {
    name: 'a player with a position',
    visits: [
      {
        address: '#analysis/rnbqkbnr/ppppp1pp/8/8/8/5p2/PPPPPPPP/RNBQKBNR_w_KQkq_-_0_4',
        place: '#analysis',
      },
      {
        address: '#analysis',
        place: '#analysis, setting up',
        goOn: setUp,
      },
      {
        address: '#analysis',
        place: '#analysis, a picture',
        goOn: readPicture,
      },
    ],
    // One of the best moves
    sees: 'xf3',
  },
  {
    name: 'a player whom the app asks who can still castle',
    visits: [{ address: '#analysis', place: '#analysis, setting up', goOn: askWhoCastles }],
    sees: 'Best moves for White',
  },
  {
    name: 'a player with an Elo',
    prepare: async (page) => {
      await page.goto('./#progress');
      // There were twelve rounds since all of these games but the one from the future.
      const games = gamesOfEveryKind(Date.UTC(2025, 11, 31));
      await readIn(page, toFile(playerAfter(11), games));
      await expect(page.getByRole('status')).toHaveText(/New or continued games: 7$/);
    },
    visits: [
      { address: '#start', place: '#start' },
      { address: '#play', place: '#play, before a game' },
      { address: '#games', place: '#games' },
      { address: '#profile', place: '#profile' },
    ],
    sees: 'After three rounds, a game is due: opponent',
  },
  {
    name: 'a player with many openings',
    prepare: (page) => keep(page, [], manyGames),
    visits: [
      { address: '#profile', place: '#profile' },
      {
        address: '#profile/white/Blumenfeld%20Countergambit%20Accepted',
        place: '#profile/…, an opening',
      },
    ],
    sees: 'Show all 7',
  },
  {
    name: 'a player whose last result could not be saved',
    prepare: async (page) => {
      await keep(page, playerAfter(12));
      await page.evaluateHandle(fillStorage);
      await page.goto('./#puzzle');
      await answer(page, () => true);
      await expect(page.getByRole('alert')).toBeVisible();
    },
    visits: everywhere,
    sees: 'Not saved',
  },
];

for (const [what, goOn] of Object.entries(aboutPictures)) {
  visitors.push({
    name: `a player with ${what}`,
    visits: [{ address: '#analysis', place: '#analysis, a picture', goOn }],
    sees: 'Best moves for White',
  });
}

for (const { name, prepare, visits, sees } of visitors) {
  for (const { address, place, goOn } of visits) {
    test(`everything on the page is in reach for ${name}: ${place}`, async ({
      browserName,
      page,
      onStart,
    }) => {
      await servePuzzles(page, forTheTest);
      await replaceEngine(page, bestMoves);
      await prepare?.(page);
      // Whoever is there already stays. The warning would be gone if the page was loaded again.
      if (!page.url().endsWith(address)) await page.goto(`./${address}`);
      if (address === visits[0]!.address) await expect(page.getByText(sees)).toBeVisible();
      await goOn?.(page);
      await isThere(page);
      await isInOrder(page, address);
      const both = ['Play normally', 'Stop at blunders'];
      if (!oldLook.has(place)) await looksRight(page, place === '#play, before a game' ? both : []);
      await everythingInReach(page, place, () => tabsStay(page, onStart));
      // By now, it is in the other language.
      await isInOrder(page, address);
      await keyLeadsThroughTabs(page, browserName);
    });
  }
}

// In all these ways, a page would look wrong. The test above has to notice each of them.
for (const { what, spoil, says } of [
  {
    what: 'a second button in colour',
    spoil: () => {
      const main = document.querySelector('[data-main]')!;
      main.after(main.cloneNode(true));
    },
    says: [
      /^several buttons in colour: Begin, Begin$/,
      /^Enter clicks on “” instead of “Begin, Begin”$/,
    ],
  },
  {
    what: 'a button that is only in colour',
    spoil: () => document.querySelector('[data-main]')!.removeAttribute('data-main'),
    says: [/^Enter clicks on “” instead of “Begin”$/],
  },
  {
    what: 'text that is too pale',
    spoil: () => void (document.querySelector<HTMLElement>('#why')!.style.color = '#808080'),
    says: [/^20 puzzles show you where you stand\.: a contrast of 3\.\d\d$/],
  },
  {
    what: 'text that is pale because of what is around it',
    spoil: () => void (document.querySelector<HTMLElement>('.next')!.style.opacity = '0.6'),
    says: [
      /^Placement test: a contrast of/,
      /^20 puzzles .*: a contrast of/,
      /^Begin: a contrast of/,
    ],
  },
  {
    what: 'text that is too small',
    spoil: () => void (document.querySelector<HTMLElement>('#why')!.style.fontSize = '10px'),
    says: [/^20 puzzles .*: 10 pixels$/],
  },
]) {
  test(`${what} does not go unnoticed`, async ({ page }) => {
    await page.goto('./#start');
    await expect(page.locator('#why')).toBeVisible();
    expect(await page.evaluate(wrongLook)).toEqual([]);
    await page.evaluate(spoil);
    expect(await page.evaluate(wrongLook)).toEqual(says.map((one) => expect.stringMatching(one)));
  });
}

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

  const isReminded = (page: Page) => keep(page, playerAfter(12));
  const analysis = { address: '#analysis', place: '#analysis', prepare: isReminded };
  const more = [
    {
      address: '#puzzle',
      place: '#puzzle',
      prepare: isReminded,
      goOn: makeMistake,
      then: 'after a mistake',
    },
    { ...analysis, goOn: setUp, then: 'setting up' },
    { ...analysis, goOn: askWhoCastles, then: 'who can still castle' },
    { ...analysis, goOn: readPicture, then: 'a picture' },
    ...Object.entries(aboutPictures).map(([then, goOn]) => ({ ...analysis, goOn, then })),
    ...inGames.map(([who, goOn]) => ({
      address: '#play',
      place: '#play, a game',
      prepare: isReminded,
      goOn,
      then: `for a player ${who}`,
    })),
    { ...testPuzzle, prepare: undefined },
    {
      address: '#games/one',
      place: '#games/…, a review',
      prepare: (page: Page) => openGame(page, veryLongGame()),
      goOn: chooseBlunder,
      then: 'with a blunder',
    },
    ...outcomes,
  ];
  // Whoever has taken the test is not asked before it any more.
  const first = everywhere.map((visit) => ({
    ...visit,
    prepare: visit.address === '#test' ? undefined : isReminded,
  }));
  for (const visit of [...first, ...more]) {
    const { address, place, goOn, prepare } = visit;
    if (oldLook.has(place)) continue;
    test(`everything is large enough: ${place}${'then' in visit ? `, ${visit.then}` : ''}`, async ({
      page,
    }) => {
      await servePuzzles(page, forTheTest);
      await replaceEngine(page, bestMoves);
      await lastingStorage(page, false);
      await prepare?.(page);
      if (!page.url().endsWith(address)) await page.goto(`./${address}`);
      await isThere(page);
      await goOn?.(page);
      if (place === '#start') {
        await expect(page.getByText('Your browser may delete your progress.')).toBeVisible();
      }
      expect(await page.evaluate(tooSmallForFingers)).toEqual([]);
    });
  }
});

/** The board plays through a blunder that the player has taken back. */
async function chooseBlunder(page: Page) {
  const blunder = page.locator('.blunders button').filter({ hasText: 'Taken back' }).first();
  await blunder.click();
  await expect(blunder).toHaveAttribute('aria-pressed', 'true');
}

/** Every page shows a board, a picture or what it is about, but not before it is there. */
const isThere = (page: Page) =>
  expect
    .poll(() =>
      page
        .getByRole('main')
        .locator('cg-board, img, h1, h2')
        // The name of a page may only be there for screen readers.
        .evaluateAll((all) => all.some(({ clientWidth }) => clientWidth > 1)),
    )
    .toBe(true);

/** Checks which tab the page belongs to, and that it has a name. */
async function isInOrder(page: Page, address: string) {
  await hasTab(page, tabs[address.split('/')[0]!]!);
  await isCalled(page, /\S/);
}

test('on the website, no room is left for the buttons of a window', async ({ page }) => {
  await servePuzzles(page, forTheTest);
  await page.goto('./#puzzle');
  await expect(arrow(page)).toBeVisible();
  for (const [width, left] of [
    [500, 8],
    [800, 16],
    [1470, 16],
  ] as const) {
    await page.setViewportSize({ width, height: 700 });
    await expect.poll(async () => (await arrow(page).boundingBox())!.x).toBe(left);
  }
});

test('the pages of the app are found, and each of them has its tab in here', () => {
  expect(pages.toSorted()).toEqual(Object.keys(tabs).toSorted());
});
