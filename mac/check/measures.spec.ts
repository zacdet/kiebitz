import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { expect, test, type App } from './app';

/** What the app may take while nobody does anything, together with all that WebKit starts for it. */
const limits = { megabytes: 150, percent: 1 };

/** How long the app is watched while nobody does anything, in seconds. */
const idle = 30;

test('the app needs little and connects to nobody', async ({ mac }) => {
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

  // A few seconds after WebKit has drawn something, it gives back what it needed for that.
  await wait(10_000);
  const first = memory(app);
  console.log(`    Memory on the first page: ${first.text}`);

  const played: Memory[] = [];
  for (const next of ['Solve a puzzle', 'Next puzzle', 'Next puzzle']) {
    await app.click(next);
    await app.solvePuzzle();
    played.push(memory(app));
  }
  const most = played.reduce((a, b) => (a.total > b.total ? a : b));
  console.log(`    Memory while somebody plays: up to ${most.text}`);

  // Now somebody thinks about a puzzle.
  await app.click('Next puzzle');
  await app.shows('Find the best move for ');
  await wait(3_000);
  const ids = app.processes().map(({ id }) => id);
  const before = processorTime(ids);
  const begin = performance.now();
  await wait(idle * 1000);
  const percent = ((processorTime(ids) - before) / (performance.now() - begin)) * 100_000;
  console.log(`    Processor while idle: ${percent.toFixed(2)} % over ${idle} s`);
  const last = memory(app);
  console.log(`    Memory after that: ${last.text}`);

  const connections = spawnSync('lsof', ['-nP', '-a', '-i', '-p', ids.join()], {
    encoding: 'utf8',
  });
  expect(connections.stdout).toBe('');
  expect(percent).toBeLessThan(limits.percent);
  expect(first.total).toBeLessThan(limits.megabytes);
  expect(last.total).toBeLessThan(limits.megabytes);
});

/** In MB, and as Activity Monitor counts. */
interface Memory {
  total: number;
  text: string;
}

/** How much memory the app takes together with all that WebKit has started for it. */
function memory(app: App): Memory {
  const ids = app.processes().map(({ id }) => `${id}`);
  // What two of them share counts only once.
  const report = run('footprint', ['-f', 'bytes', ...ids]);
  const megabytes = (bytes: string) => Number(bytes) / 1024 ** 2;
  const parts = [...report.matchAll(/^(?:com\.apple\.WebKit\.)?(\w+) \[.*Footprint: (\d+) B/gm)];
  const total = megabytes(/^Summary Footprint: (\d+) B/m.exec(report)![1]!);
  const list = parts.map(([, name, bytes]) => `${name} ${megabytes(bytes!).toFixed(0)}`);
  return { total, text: `${total.toFixed(0)} MB (${list.join(', ')})` };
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
