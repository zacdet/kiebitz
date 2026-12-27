import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { expect, test, type App } from './app';

/** What the app may take, together with all that WebKit starts for it. */
const limits = {
  /** Megabytes, a few seconds after there was something new to see */
  atRest: 150,
  /** Megabytes at any moment */
  atMost: 250,
  /** Percent of one processor while nobody does anything */
  processor: 1,
};

/** How long the app is watched while nobody does anything, in seconds. */
const idle = 30;

test('the app needs little and connects to nobody', async ({ mac }) => {
  // Most of it is waiting and a whole round.
  test.slow();
  const starts: string[] = [];
  const start = async () => {
    const begin = performance.now();
    const app = await mac.start();
    // Until there is something to see
    await app.evaluate(() => new Promise((seen) => requestAnimationFrame(() => seen(true))));
    starts.push(((performance.now() - begin) / 1000).toFixed(2));
    return app;
  };
  for (let i = 0; i < 2; i++) await (await start()).quit();
  const app = await start();
  console.log(`    Start: ${starts.join(' s, ')} s`);

  // WebKit gives back what it needed for drawing.
  await wait(10_000);
  const onFirstPage = memory(app, 'now');
  console.log(`    Memory on the first page: ${onFirstPage.text}`);

  await app.click('Mixed round');
  for (let place = 1; place <= 10; place++) {
    await app.solvePuzzle();
    await app.click(place < 10 ? 'Next puzzle' : 'Outcome');
  }
  await app.shows('Another round');
  const atMost = memory(app, 'at most');
  console.log(`    Memory at most, after a whole round: ${atMost.text}`);

  // Now somebody thinks about a puzzle.
  await app.click('Another round');
  await app.shows('Find the best move for ');
  await wait(3_000);
  const ids = idsOf(app);
  const before = processorTime(ids);
  const begin = performance.now();
  await wait(idle * 1000);
  const percent = ((processorTime(ids) - before) / (performance.now() - begin)) * 100_000;
  console.log(`    Processor while idle: ${percent.toFixed(2)} % over ${idle} s`);
  const withPuzzle = memory(app, 'now');
  console.log(`    Memory with a puzzle on the board: ${withPuzzle.text}`);

  const connections = spawnSync('lsof', ['-wnP', '-a', '-i', '-p', ids.join()], {
    encoding: 'utf8',
  });
  expect(connections).toMatchObject({ stdout: '', stderr: '' });
  expect(percent).toBeLessThan(limits.processor);
  expect(onFirstPage.total).toBeLessThan(limits.atRest);
  expect(withPuzzle.total).toBeLessThan(limits.atRest);
  expect(atMost.total).toBeLessThan(limits.atMost);
});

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
