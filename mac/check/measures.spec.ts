import { execFileSync, spawnSync } from 'node:child_process';
import { loadavg } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { INITIAL_FEN } from 'chessops/fen';
import type { Search } from '../../e2e/pages/engine';
import texts from '../../src/i18n/en/placement';
import { expect, test, type App } from './app';

/** What the app may take, together with all that WebKit starts for it. */
const limits = {
  /** Megabytes, a few seconds after there was something new to see */
  atRest: 150,
  /** Megabytes at any moment */
  atMost: 250,
  /** The same two from the first wrong move on. That one starts the chess engine. */
  withEngine: { atRest: 250, atMost: 350 },
  /** Percent of one processor while nobody does anything */
  processor: 1,
};

/** How long the app is watched while nobody does anything, in seconds. */
const idle = 30;

// If other programs keep the Mac busy, only the memory says something about the app.
test.beforeEach(() => console.log(`    Load of this Mac: ${loadavg()[0]!.toFixed(1)}`));

test('the app needs little and connects to nobody', async ({ mac }) => {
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
  console.log(`    Start: ${starts.join(' s, ')} s`);

  // WebKit gives back what it needed for drawing.
  await wait(10_000);
  const onStartPage = memory(app, 'now');
  console.log(`    Memory on the start page: ${onStartPage.text}`);

  await app.click('Practise');
  await app.click('Play');
  await playRound(app, () => app.solvePuzzle());
  console.log('    After a whole round:');
  const withoutEngine = await needsSoFar(app);

  // The first wrong move loads the engine. That takes the most right after something has moved on
  // the board, because WebKit still has all that it needs for drawing.
  let replies = 0;
  await playRound(app, async (place) => {
    if (place === 1) await app.solvePuzzle();
    else if (await app.missPuzzle()) replies++;
  });
  console.log(`    After another one with 9 wrong moves and ${replies} replies from the engine:`);
  const withEngine = await needsSoFar(app);

  const connections = spawnSync('lsof', ['-wnP', '-a', '-i', '-p', idsOf(app).join()], {
    encoding: 'utf8',
  });
  expect(connections).toMatchObject({ stdout: '', stderr: '' });
  expect(onStartPage.total).toBeLessThan(limits.atRest);
  expect(withoutEngine.atMost).toBeLessThan(limits.atMost);
  expect(withoutEngine.atRest).toBeLessThan(limits.atRest);
  expect(withoutEngine.processor).toBeLessThan(limits.processor);
  expect(replies).toBeGreaterThan(0);
  expect(withEngine.atMost).toBeLessThan(limits.withEngine.atMost);
  expect(withEngine.atRest).toBeLessThan(limits.withEngine.atRest);
  expect(withEngine.processor).toBeLessThan(limits.processor);
});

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
  // Without the first line that scripts/engine-file.ts adds, it takes at least eight times as long.
  expect(behind).toBeLessThan(5 * inFront);
});

/** Plays ten puzzles, from the one on the board to the outcome of the round. */
async function playRound(app: App, play: (place: number) => Promise<unknown>): Promise<void> {
  for (let place = 1; place <= 10; place++) {
    await play(place);
    await app.click(place < 10 ? 'Next puzzle' : 'Outcome');
  }
  await app.shows('Another round');
}

/** What the app has taken at most up to now, and what it takes while somebody thinks. */
async function needsSoFar(app: App) {
  const atMost = memory(app, 'at most');
  console.log(`      Memory at most: ${atMost.text}`);
  await app.click('Another round');
  await app.shows('Find the best move for ');
  await wait(3_000);
  const ids = idsOf(app);
  const before = processorTime(ids);
  const begin = performance.now();
  await wait(idle * 1000);
  const processor = ((processorTime(ids) - before) / (performance.now() - begin)) * 100_000;
  console.log(`      Processor while idle: ${processor.toFixed(2)} % over ${idle} s`);
  const atRest = memory(app, 'now');
  console.log(`      Memory with a puzzle on the board: ${atRest.text}`);
  return { atMost: atMost.total, atRest: atRest.total, processor };
}

/**
 * How long the engine takes for a quarter of what the app wants to know after a wrong move. The one
 * in the middle of three counts: the first search has to wait until the engine is loaded, and even
 * an engine that falls asleep is fast now and then.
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
