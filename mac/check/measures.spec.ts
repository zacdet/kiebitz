import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { deflateSync } from 'node:zlib';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import type { Answer, Search } from '../../e2e/pages/engine';
import { foolsMate, games, longGames, playGame } from '../../e2e/support/game';
import { keptAs, unseenGame } from '../../e2e/support/review';
import { part, SIGNATURE, type WholePicture } from '../../scripts/png';
import type { Case } from '../../src/game/cases.test-support';
import type { KeptEntry } from '../../src/game/entry';
import type { Game } from '../../src/game/game';
import { opponents } from '../../src/game/opponents';
import { manyGames } from '../../src/game/pgn.test-support';
import { knownMovesOf, type KnownMove } from '../../src/game/test-games.test-support';
import aftermath from '../../src/i18n/en/aftermath';
import board from '../../src/i18n/en/board';
import halt from '../../src/i18n/en/halt';
import openings from '../../src/i18n/en/openings';
import picture from '../../src/i18n/en/picture';
import texts from '../../src/i18n/en/placement';
import practice from '../../src/i18n/en/practice';
import setUp from '../../src/i18n/en/setup';
import { named, open } from '../../src/image/screenshots.test-support';
import { toFile } from '../../src/progress/file';
import { randomNumbers } from '../../src/rating/simulated-player';
import { TWICE } from '../../src/why/ask';
import { expect, test, type App, type Mac } from './app';

/**
 * How many megabytes the app may take, together with all that WebKit starts for it: at rest, which
 * is a few seconds after there was something new to see, and at any moment. The first wrong move
 * starts the chess engine, and so do the analysis board and every game.
 */
const windows = [
  {
    name: 'as large as at the first start',
    withoutEngine: { atRest: 150, atMost: 250 },
    withEngine: { atRest: 250, atMost: 350 },
  },
  {
    // WebKit needs more to draw a larger window, even if the board in it is not larger.
    name: 'that fills the screen of a MacBook',
    frame: '{{0, 0}, {1470, 923}}',
    withoutEngine: { atRest: 150, atMost: 300 },
    withEngine: { atRest: 250, atMost: 400 },
  },
];

/** What it may take of one processor while nobody does anything, in percent. */
const processor = 1;

/** How long the app is watched while nobody does anything, in seconds. */
const idle = 30;

/** How long an opponent may think about a move on average, in seconds. */
const patience = 1.5;

/** How long the page may take to answer while the engine works on the review of a game, in seconds. */
const busy = 1;

// If other programs keep the Mac busy, only the memory says something about the app.
test.beforeEach(() => console.log(`    Load of this Mac: ${loadavg()[0]!.toFixed(1)}`));

for (const { name, frame, ...limits } of windows) {
  test(`in a window ${name}, the app needs little and connects to nobody`, async ({ mac }) => {
    // Most of it is waiting and two whole rounds.
    test.setTimeout(600_000);
    const starts: string[] = [];
    const start = async () => {
      const begin = performance.now();
      const app = await mac.start();
      // Until there is something to see. The app first has to find out with which page it begins.
      await app.evaluate(async () => {
        do await new Promise((next) => requestAnimationFrame(next));
        while (!document.body.innerText);
      });
      starts.push(((performance.now() - begin) / 1000).toFixed(2));
      return app;
    };
    // The app begins with the test until there is a result of a round, then with the start page.
    const first = await start();
    await first.click(texts.skip);
    await first.solvePuzzle();
    await first.quit();
    await (await start()).quit();
    const app = await start();
    if (frame) await app.move(frame);
    console.log(`    In a window ${name}:`);
    console.log(`    Start: ${starts.join(' s, ')} s`);

    // WebKit gives back what it needed for drawing.
    await wait(10_000);
    const onStartPage = memory(app, 'now');
    console.log(`    Memory on the start page: ${onStartPage.text}`);

    await app.goTo('practise');
    await app.click(practice.mixed);
    await playRound(app, () => app.solvePuzzle());
    console.log('    After a whole round:');
    const withoutEngine = await needsSoFar(app, nextRound);

    // The first wrong move loads the engine. That takes the most right after something has moved on
    // the board, because WebKit still has all that it needs for drawing.
    let replies = 0;
    await playRound(app, async (place) => {
      if (place === 1) await app.solvePuzzle();
      else if (await app.missPuzzle()) replies++;
    });
    console.log(`    After another one with 9 wrong moves and ${replies} replies from the engine:`);
    const withEngine = await needsSoFar(app, nextRound);

    const connections = spawnSync('lsof', ['-wnP', '-a', '-i', '-p', idsOf(app).join()], {
      encoding: 'utf8',
    });
    expect(connections).toMatchObject({ stdout: '', stderr: '' });
    expect(onStartPage.total).toBeLessThan(limits.withoutEngine.atRest);
    expect(withoutEngine.atMost).toBeLessThan(limits.withoutEngine.atMost);
    expect(withoutEngine.atRest).toBeLessThan(limits.withoutEngine.atRest);
    expect(withoutEngine.processor).toBeLessThan(processor);
    expect(replies).toBeGreaterThan(0);
    expect(withEngine.atMost).toBeLessThan(limits.withEngine.atMost);
    expect(withEngine.atRest).toBeLessThan(limits.withEngine.atRest);
    expect(withEngine.processor).toBeLessThan(processor);
  });
}

for (const { name, frame, withEngine: limits } of windows) {
  test(`in a window ${name}, the analysis board needs little, too`, async ({ mac }) => {
    // The engine thinks for some seconds about each position, and most of the rest is waiting.
    test.setTimeout(300_000);
    const app = await mac.start();
    // A click right before that would get lost.
    if (frame) await app.move(frame);
    const play = async (from: string, to: string) => {
      await app.playerOf('white').move(from, to);
      // Unless the test waits for its result, the next move comes in the middle of the search.
      await wait(1_000);
    };
    await app.goTo('analyse');
    await engineRests(app);
    await play('e2', 'e4');
    await play('e7', 'e5');
    await play('g1', 'f3');
    await engineRests(app);
    // The board shows how it can go on after this move, and then it comes back.
    await app.click('knight c6');
    await wait(10_000);
    await play('b8', 'c6');
    await engineRests(app);

    console.log(`    On the analysis board, in a window ${name}:`);
    const needs = await needsSoFar(app);
    expect(needs.atMost).toBeLessThan(limits.atMost);
    expect(needs.atRest).toBeLessThan(limits.atRest);
    expect(needs.processor).toBeLessThan(processor);
  });
}

for (const { name, frame, withEngine: limits } of windows) {
  test(`in a window ${name}, reading a screenshot needs little, too`, async ({ mac }) => {
    // Most of it is waiting for the engine.
    test.setTimeout(300_000);
    const app = await mac.start();
    // A click right before that would get lost.
    if (frame) await app.move(frame);
    const file = join(mac.home, 'screenshot.png');
    writeFileSync(file, onLargeScreen(open(named('first/screen-1'))));
    await app.goTo('analyse');
    // The engine has taken its memory by then, and it keeps that.
    await engineRests(app);
    const begin = performance.now();
    await app.paste(file);
    await app.shows(setUp.clear);
    const seconds = (performance.now() - begin) / 1000;
    // Nobody looks at the position for less than that before they answer.
    await wait(2_000);
    // Whatever the app is not sure about, it is right. A real click would only count a moment later.
    const agree = () =>
      app.evaluate((name) => {
        const buttons = [...document.querySelectorAll('button')];
        const button = buttons.find(({ textContent }) => textContent.trim() === name);
        button?.click();
        return !!button;
      }, picture.right);
    while (await agree());
    await app.click('White to move');
    await app.click(setUp.done);
    await engineRests(app);

    console.log(`    After a screenshot of 5120 by 2880 points, in a window ${name}:`);
    console.log(`      Read in ${seconds.toFixed(1)} s`);
    const needs = await needsSoFar(app);
    expect(needs.atMost).toBeLessThan(limits.atMost);
    expect(needs.atRest).toBeLessThan(limits.atRest);
    expect(needs.processor).toBeLessThan(processor);
  });
}

for (const { name, frame, withEngine: limits } of windows) {
  // The engine has nothing to do in other games that it does not do in these as well.
  const needsLittle =
    'a game that stops at blunders and the review of another one need little, too';
  test(`in a window ${name}, ${needsLittle}, even after 500 others`, async ({ mac }) => {
    // Most of it is waiting and a long game.
    test.setTimeout(480_000);
    const unseen = unseenGame();
    await fillWithGames(mac, [
      ...longGames(500, { areEvaluated: true, haveStopped: true }),
      // The latest of them, so it is in sight at once. To get to the last one takes a while.
      ...keptAs('unseen', unseen, Date.parse('2026-02-01T12:00:00Z')),
    ]);
    const app = await mac.start();
    // A click right before that would get lost.
    if (frame) await app.move(frame);
    const play = async (known: Case, moves = known.moves) => {
      const player = await app.beginGame(known);
      const sees = async (position: string) => {
        const look = async () => {
          // This player stays with every blunder.
          if (await app.has(halt.stay)) await app.click(halt.stay);
          return app.pieces(known.player);
        };
        await expect.poll(look, { intervals: [50] }).toBe(position);
      };
      await playGame({ ...player, sees }, known.player, moves);
    };
    // The strongest opponent keeps the engine busy for the longest time.
    const strongest = games.filter(({ opponent }) => opponent === opponents.length);
    await play(strongest.find(({ least }) => least)!);
    await app.click('Another game');
    // At the end of this one, the player lets the opponent give mate.
    const short = strongest.find(({ moves }) => moves === foolsMate)!;
    await play(short, foolsMate.slice(0, foolsMate.lastIndexOf(' ')));
    await app.shows(aftermath.mate);
    await app.shows(halt.search);
    // Until that is clear, the engine still has something to do.
    await expect.poll(() => app.has(halt.open)).toBe(false);

    console.log(`    In a game that has stopped at a blunder, in a window ${name}:`);
    const needs = await needsSoFar(app);
    // Then the player looks at the others, once this game is over.
    await app.click(halt.stay);
    await app.goBackTo('Your games');
    // Only a few of them have a line so far, but each of those says how many there are.
    const count = () => app.evaluate(() => document.querySelector('[role=listitem]')?.ariaSetSize);
    await expect.poll(count).toBe('503');
    const slowest = await lookBack(mac, app, unseen);
    console.log('    After a look at all games and at the review of one of them:');
    const withReview = await needsSoFar(app);
    for (const { atMost, atRest, processor: percent } of [needs, withReview]) {
      expect(atMost).toBeLessThan(limits.atMost);
      expect(atRest).toBeLessThan(limits.atRest);
      expect(percent).toBeLessThan(processor);
    }
    expect(slowest).toBeLessThan(busy);
  });
}

for (const { name, frame, withEngine: limits } of windows) {
  test(`in a window ${name}, analysing a whole game needs little, too`, async ({ mac }) => {
    // The engine thinks for some seconds about each of the 81 positions.
    test.setTimeout(900_000);
    const unseen = unseenGame();
    await fillWithGames(mac, keptAs('unseen', unseen));
    const app = await mac.start();
    // A click right before that would get lost.
    if (frame) await app.move(frame);
    await app.focus();
    await app.evaluate(() => void (location.hash = '#games/unseen'));
    const isReviewed = () => app.evaluate(() => !!document.querySelector('table[aria-busy=false]'));
    await app.shows('Your blunders');
    // By then, the engine has begun to look at the game.
    await wait(3_000);
    expect(await isReviewed(), 'the review is still at work').toBe(false);
    await app.click('Analyse');
    const begin = performance.now();
    for (const { ply, position } of unseen.line.steps()) {
      if (ply > 0) await app.click(board.forward);
      await app.playerOf('white').sees(makeBoardFen(position.board));
      await engineRests(app);
    }
    const minutes = (performance.now() - begin) / 60_000;
    console.log(`    After a whole game on the analysis board, in a window ${name}:`);
    console.log(`      ${unseen.line.ply + 1} positions in ${minutes.toFixed(1)} minutes`);
    const onBoard = await needsSoFar(app);
    // There, the engine goes on with what it had no time for. The reasons come last.
    await app.goBackTo('Review');
    const kept = () => readFileSync(join(mac.dataFolder, 'games.jsonl')).toString();
    await expect.poll(kept, { intervals: [500], timeout: 180_000 }).toContain(`"nodes":${TWICE}`);
    expect(await isReviewed()).toBe(true);
    console.log('    And then back in its review:');
    const inReview = await needsSoFar(app);
    for (const { atMost, atRest, processor: percent } of [onBoard, inReview]) {
      expect(atMost).toBeLessThan(limits.atMost);
      expect(atRest).toBeLessThan(limits.atRest);
      expect(percent).toBeLessThan(processor);
    }
  });
}

for (const { name, frame, withoutEngine: limits } of windows) {
  test(`in a window ${name}, all of a file with 1,000 games needs little, too`, async ({ mac }) => {
    const app = await mac.start();
    // A click right before that would get lost.
    if (frame) await app.move(frame);
    const file = join(mac.home, 'games.pgn');
    writeFileSync(file, manyGames(1000));
    await app.goTo('play');
    await app.click('Read in games');
    await app.pickNext(file);
    const begin = performance.now();
    await app.click('Choose a file');
    await app.shows('Games in this file: 1000');
    const seconds = (performance.now() - begin) / 1000;
    // The list follows a moment later. Without it, the way to its end would be over at once.
    await app.shows('InventedRook – Made up № 1');
    // Whoever looks for the oldest one flies past all others, and none of these has to be there. On
    // the way back they are slower, and every one of them appears.
    const there = await app.evaluate(goThrough, 8);
    await app.shows('InventedRook – Made up № 1000');
    const back = await app.evaluate(goThrough, -2.5);

    console.log(`    With 1,000 games from a file, in a window ${name}:`);
    console.log(
      `      Read in ${seconds.toFixed(1)} s. On the way to the last one, ${there} of them appeared, and on the slower way back ${back}.`,
    );
    const needs = await needsSoFar(app);
    expect(there).toBeLessThan(200);
    expect(back).toBeGreaterThan(900);
    expect(needs.atMost).toBeLessThan(limits.atMost);
    expect(needs.atRest).toBeLessThan(limits.atRest);
    expect(needs.processor).toBeLessThan(processor);
  });
}

/**
 * Runs in the page: goes to the end of a long list, so many windows per second, or back to its
 * beginning if there is a minus. Returns how many of its lines were there meanwhile.
 */
async function goThrough(speed: number): Promise<number> {
  const { body } = document;
  const seen = new Set<string | null>();
  const observer = new MutationObserver(() => {
    for (const line of document.querySelectorAll('[role=listitem]')) seen.add(line.ariaPosInSet);
  });
  observer.observe(body, { childList: true, subtree: true });
  const { scrollTop: from, scrollHeight, clientHeight } = body;
  const way = speed < 0 ? -from : scrollHeight - clientHeight - from;
  const begin = performance.now();
  for (let share = 0; share < 1;) {
    await new Promise((next) => requestAnimationFrame(next));
    const windows = (speed * (performance.now() - begin)) / 1000;
    share = Math.min((windows * clientHeight) / way, 1);
    body.scrollTo(0, from + share * way);
  }
  observer.disconnect();
  return seen.size;
}

test('no opponent thinks for long', async ({ mac }) => {
  const app = await mac.start();
  await app.open('check/engine.html');
  const answer = async (known: KnownMove) =>
    (await (window as unknown as { answer: Answer }).answer(known)).duration / 1000;
  // The first search has to wait until the engine is loaded.
  await app.evaluate(answer, knownMovesOf(1, 1)[0]!);
  for (const [i] of opponents.entries()) {
    const times: number[] = [];
    // From the beginning, the middle and the end of its games
    for (const known of knownMovesOf(i + 1, 12)) times.push(await app.evaluate(answer, known));
    const mean = times.reduce((sum, time) => sum + time, 0) / times.length;
    const longest = Math.max(...times);
    console.log(
      `    Opponent ${i + 1} thinks for ${mean.toFixed(2)} s, at most for ${longest.toFixed(2)} s`,
    );
    expect(mean, `opponent ${i + 1}`).toBeLessThan(patience);
  }
});

test('500 games go into a file and come out of one', async ({ mac }) => {
  const { withoutEngine: limits } = windows[0]!;
  const file = join(mac.home, 'again.json');
  await fillWithGames(
    mac,
    longGames(500, { areEvaluated: true, haveStopped: true }),
    limits.atMost,
  );
  const app = await mac.start();
  await app.focus();
  await app.toProgress();
  await app.pickNext(file);
  await app.click('Save as a file');
  await expect.poll(() => existsSync(file)).toBe(true);
  const saving = memory(app, 'at most');
  console.log(`    Memory at most, for saving: ${saving.text}`);
  expect(saving.total).toBeLessThan(limits.atMost);
});

test('the start page looks for blunders in 500 games, and nobody notices', async ({ mac }) => {
  // It rests after every game, and the test watches it twice while nobody does anything.
  test.setTimeout(300_000);
  const { withoutEngine: limits } = windows[0]!;
  const first = await mac.start();
  await first.click(texts.skip);
  // After a mixed round, it can be the turn of the mistakes. Before that, nobody looks for them.
  await first.solvePuzzle();
  const without = await secondsToSuggest(first);
  await first.quit();
  await fillWithGames(mac, longGames(500, { areEvaluated: true, haveStopped: true }));
  const start = async (games: string) => {
    const app = await mac.start();
    const begin = performance.now();
    await expect.poll(() => app.evaluate(lookedThrough), { timeout: 120_000 }).toBe(500);
    const seconds = (performance.now() - begin) / 1000;
    console.log(`    It knows 500 games ${games} after ${seconds.toFixed(0)} s:`);
    const needs = await needsSoFar(app);
    expect(needs.atMost).toBeLessThan(limits.atMost);
    expect(needs.atRest).toBeLessThan(limits.atRest);
    expect(needs.processor).toBeLessThan(processor);
    return app;
  };
  await (await start('that nobody has looked through')).quit();
  const app = await start('that somebody has looked through');
  // To change pages this fast takes more memory than all of the above, even without any games.
  const known = await secondsToSuggest(app);
  await app.evaluate(forgetBlunders);
  const unknown = await secondsToSuggest(app);
  console.log(`    The start page takes ${without.usually.toFixed(2)} s without any games.`);
  console.log(`      If somebody has looked through 500 of them: ${known.usually.toFixed(2)} s`);
  console.log(`      If nobody has, at most: ${unknown.atMost.toFixed(2)} s`);
  expect(known.usually - without.usually).toBeLessThan(0.5);
  expect(unknown.atMost - without.usually).toBeLessThan(0.5);
});

for (const { name, frame, withoutEngine: limits } of windows) {
  test(`in a window ${name}, the profile with 500 games needs little, too`, async ({ mac }) => {
    // The app rests after every game that it looks through.
    test.setTimeout(300_000);
    await fillWithGames(mac, longGames(500, { areEvaluated: true, areDifferent: true }));
    const app = await mac.start();
    // A click right before that would get lost.
    if (frame) await app.move(frame);
    await app.toProfile();
    await app.shows(openings.white);
    const isComplete = () =>
      app.evaluate((text) => !document.body.innerText.includes(text), openings.stillLooking);
    await expect.poll(isComplete, { timeout: 120_000 }).toBe(true);
    console.log(`    With 500 games, in a window ${name}, on the profile:`);
    const onProfile = await needsSoFar(app);
    const opening = await app.evaluate(
      () => document.querySelector<HTMLElement>('main [href^="#profile/"] b')!.innerText,
    );
    await app.click(opening);
    await app.shows(openings.since);
    console.log('    And on the page of an opening:');
    const onOpening = await needsSoFar(app);
    for (const needs of [onProfile, onOpening]) {
      expect(needs.atMost).toBeLessThan(limits.atMost);
      expect(needs.atRest).toBeLessThan(limits.atRest);
      expect(needs.processor).toBeLessThan(processor);
    }
  });
}

test('the engine does not fall asleep behind another window', async ({ mac }) => {
  // Most of it is waiting.
  test.slow();
  const app = await mac.start();
  await app.open('check/engine.html');
  const inFront = await secondsToSearch(app);
  await app.cover(true);
  const behind = await secondsToSearch(app);
  console.log(
    `    A search takes ${inFront.toFixed(1)} s, behind another window ${behind.toFixed(1)} s`,
  );
  // Without the first line that scripts/engine-file.ts adds, it takes at least seven times as long.
  expect(behind).toBeLessThan(5 * inFront);
});

/**
 * The file of a screenshot with the same picture on one of the largest screens there are. Its first
 * lines are as uneven as a photo, so nothing makes them much smaller, and the file has 3 MB. None
 * of 58 real screenshots had more at this size.
 */
function onLargeScreen({ width, height, data }: WholePicture): Buffer {
  const large = { width: 5120, height: 2880 };
  const scale = Math.min(large.width / width, large.height / height);
  const random = randomNumbers(1);
  // Every line begins with a byte that says how it is written. What lies outside is white.
  const size = 1 + 4 * large.width;
  const lines = Buffer.alloc(large.height * size, 255);
  for (let y = 0; y < large.height; y++) {
    lines[y * size] = 0;
    const uneven = y < 270 ? 12 : 0;
    for (let x = 0; x < large.width; x++) {
      const [column, row] = [Math.floor(x / scale), Math.floor(y / scale)];
      if (column >= width || row >= height) continue;
      const from = 4 * (row * width + column);
      data.subarray(from, from + 3).forEach((value, k) => {
        lines[y * size + 1 + 4 * x + k] = Math.max(0, value - uneven * random());
      });
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(large.width, 0);
  head.writeUInt32BE(large.height, 4);
  head.set([8, 6], 8);
  const points = part('IDAT', deflateSync(lines, { level: 1 }));
  return Buffer.concat([SIGNATURE, part('IHDR', head), points, part('IEND', Buffer.of())]);
}

/** The player reads these games in, and quits the app. It may need so much for that. */
async function fillWithGames(mac: Mac, games: KeptEntry[], atMost = Infinity): Promise<void> {
  const count = games.filter(({ kind }) => kind === 'beginning').length;
  const app = await mac.start();
  const file = join(mac.home, 'games.json');
  writeFileSync(file, toFile([], games));
  // Straight there, because no other page is to need anything before.
  await app.evaluate(() => void (location.hash = '#progress'));
  await app.focus();
  await app.pickNext(file);
  const begin = performance.now();
  await app.click('Read in a file');
  await app.shows(`New or continued games: ${count}`);
  const seconds = (performance.now() - begin) / 1000;
  const reading = memory(app, 'at most');
  await app.quit();
  const [saved, kept] = [file, join(mac.dataFolder, 'games.jsonl')].map((name) =>
    (statSync(name).size / 1e6).toFixed(2),
  );
  console.log(`    ${count} games take ${saved} MB in a file and ${kept} MB in the app.`);
  console.log(`    To read them in takes ${seconds.toFixed(1)} s and at most: ${reading.text}`);
  expect(reading.total).toBeLessThan(atMost);
}

/**
 * The player opens the review of a game in the list that the engine has not looked at so far, and uses
 * it at once. How long that takes depends on how fast the Mac is at the moment, so there is no limit
 * for it. Returns how long the page takes to answer at most while the engine works, in seconds.
 */
async function lookBack(mac: Mac, app: App, { beginning, line }: Game): Promise<number> {
  const file = join(mac.dataFolder, 'games.jsonl');
  const { size } = statSync(file);
  const added = () => readFileSync(file).subarray(size).toString();
  const begin = performance.now();
  const say = (what: string) =>
    console.log(`      ${what} after ${((performance.now() - begin) / 1000).toFixed(1)} s`);
  let slowest = 0;
  const until = (isTrue: () => boolean) => {
    const ask = async () => {
      const asked = performance.now();
      const answer = await app.evaluate(isTrue);
      slowest = Math.max(slowest, (performance.now() - asked) / 1000);
      return answer;
    };
    return expect.poll(ask, { intervals: [20], timeout: 180_000 }).toBe(true);
  };
  console.log(`    The review of a game of ${line.ply / 2} moves for each side:`);
  await app.click(`Opponent ${beginning.opponent!.number}`);
  await app.click(board.last);
  await app.playerOf('white').sees(makeBoardFen(line.position.board));
  say('The last position is on the board');
  const isBusy = () => !!document.querySelector('table[aria-busy=true]');
  expect(await app.evaluate(isBusy), 'the engine is still at work').toBe(true);
  // The description of the curve says how the game has ended as soon as that is clear.
  await until(() => !!document.querySelector('[role=img][aria-label*=", at the end "]'));
  say('The curve is complete');
  await until(() => !!document.querySelector('table[aria-busy=false]'));
  say('The numbers are final');
  // For the reasons, the engine takes the longest looks, and they come last.
  await expect.poll(added, { intervals: [500], timeout: 180_000 }).toContain(`"nodes":${TWICE}`);
  say('All reasons are there');
  console.log(`      The page answers within ${(slowest * 1000).toFixed(0)} ms`);
  console.log(`      All of it takes ${(added().length / 1000).toFixed(1)} kB`);
  return slowest;
}

/** Plays ten puzzles, from the one on the board to the outcome of the round. */
async function playRound(app: App, play: (place: number) => Promise<unknown>): Promise<void> {
  for (let place = 1; place <= 10; place++) {
    await play(place);
    await app.click(place < 10 ? 'Next puzzle' : 'Outcome');
  }
  await app.shows('Another round');
}

async function nextRound(app: App): Promise<void> {
  await app.click('Another round');
  await app.shows('Find the best move for ');
}

/** How long the start page takes to say what is next: the one in the middle of five, and the longest. */
async function secondsToSuggest(app: App): Promise<{ usually: number; atMost: number }> {
  const suggest = async () => {
    const until = async (isThere: boolean) => {
      while (!!document.querySelector('#why') !== isThere) {
        await new Promise((next) => requestAnimationFrame(next));
      }
    };
    location.hash = '#practice';
    await until(false);
    const begin = performance.now();
    location.hash = '#start';
    await until(true);
    return (performance.now() - begin) / 1000;
  };
  const times: number[] = [];
  for (let i = 0; i < 5; i++) times.push(await app.evaluate(suggest));
  times.sort((a, b) => a - b);
  return { usually: times[2]!, atMost: times[4]! };
}

/** In how many games the app knows by now which blunders there are. */
const lookedThrough = () =>
  Object.entries(localStorage).filter(
    ([key, known]) => key.startsWith('freibauer.blunders.') && String(known).startsWith('{'),
  ).length;

/** From now on, it does not know that any more. */
const forgetBlunders = () => {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('freibauer.blunders.')) localStorage.removeItem(key);
  }
};

/** Waits until the analysis board has its last result about the position. */
async function engineRests(app: App): Promise<void> {
  const isFinal = () =>
    app.evaluate(() => !!document.querySelector('[role=status][aria-busy=false]'));
  await expect.poll(isFinal).toBe(true);
}

/**
 * What the app has taken at most up to now, and what it takes while somebody thinks. For that,
 * `next` may first put something new on the board.
 */
async function needsSoFar(app: App, next?: (app: App) => Promise<void>) {
  const atMost = memory(app, 'at most');
  console.log(`      Memory at most: ${atMost.text}`);
  await next?.(app);
  await wait(3_000);
  const ids = idsOf(app);
  const before = processorTime(ids);
  const begin = performance.now();
  await wait(idle * 1000);
  const percent = ((processorTime(ids) - before) / (performance.now() - begin)) * 100_000;
  console.log(`      Processor while idle: ${percent.toFixed(2)} % over ${idle} s`);
  const atRest = memory(app, 'now');
  console.log(`      Memory at rest: ${atRest.text}`);
  return { atMost: atMost.total, atRest: atRest.total, processor: percent };
}

/**
 * How long the engine takes for a quarter of its first search after a wrong move. The one in the
 * middle of three counts: the first search has to wait until the engine is loaded, and even an
 * engine that falls asleep is fast now and then.
 */
async function secondsToSearch(app: App): Promise<number> {
  const search = async (fen: string, nodes: number) => {
    const begin = performance.now();
    await (window as unknown as { search: Search }).search(fen, nodes);
    return (performance.now() - begin) / 1000;
  };
  const times: number[] = [];
  for (let i = 0; i < 3; i++) times.push(await app.evaluate(search, INITIAL_FEN, 250_000));
  return times.toSorted((a, b) => a - b)[1]!;
}

/**
 * How many megabytes the app takes together with all that WebKit has started for it, or has taken
 * at most since it was started. The system keeps the highest number of every process. They need not
 * belong to the same moment, so the app has never taken more than all of them together.
 */
function memory(app: App, when: 'now' | 'at most'): { total: number; text: string } {
  const ids = idsOf(app);
  const report = run('footprint', ['-f', 'bytes', ...ids.map(String)]);
  const kind = when === 'now' ? 'phys_footprint' : 'phys_footprint_peak';
  const processes = new RegExp(
    `^(?:com\\.apple\\.WebKit\\.)?(\\w+) \\[[^]*? ${kind}: (\\d+) B`,
    'gm',
  );
  const sizes = [...report.matchAll(processes)].map(([, name, bytes]) => ({
    name,
    megabytes: Number(bytes) / 1024 ** 2,
  }));
  // Should the report ever look different, this must not find that the app needs nothing.
  expect(sizes, report).toHaveLength(ids.length);
  const total = sizes.reduce((sum, { megabytes }) => sum + megabytes, 0);
  const list = sizes.map(({ name, megabytes }) => `${name} ${megabytes.toFixed(0)}`);
  return { total, text: `${total.toFixed(0)} MB (${list.join(', ')})` };
}

/** The processes to measure. Without a part of WebKit, the app would seem to need less. */
function idsOf(app: App): number[] {
  const processes = app.processes();
  const names = processes.map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(['WebContent', 'GPU', 'Networking']));
  return processes.map(({ id }) => id);
}

/** How many seconds processes have kept the processor busy so far. */
function processorTime(ids: number[]): number {
  return run('ps', ['-o', 'time=', '-p', ids.join()])
    .trim()
    .split('\n')
    .map((time) => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0))
    .reduce((sum, seconds) => sum + seconds, 0);
}

/** In other languages, numbers would look different. */
const run = (program: string, options: string[]) =>
  execFileSync(program, options, { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
