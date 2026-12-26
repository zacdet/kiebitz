import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { expect, test, type App } from './app';

/** What the app may take, together with everything WebKit starts for it. */
const limits = { megabytes: 150, percent: 1 };

/** How long the app is watched while nobody uses it, in seconds. */
const idle = 30;

test('the app needs little and connects to nobody', async ({ mac }) => {
  test.setTimeout(90_000);
  const starts: string[] = [];
  let app: App | undefined;
  for (let i = 0; i < 3; i++) {
    await app?.quit();
    const begin = performance.now();
    app = await mac.start();
    // Until there is something to see
    await app.evaluate(() => new Promise((seen) => requestAnimationFrame(() => seen(true))));
    starts.push(((performance.now() - begin) / 1000).toFixed(2));
  }
  console.log(`    Start: ${starts.join(' s, ')} s`);

  await app!.click('Solve a puzzle');
  await app!.solvePuzzle();
  await app!.click('Freibauer');
  await app!.shows('Solved today: 1');
  // What the click has set off is over by then.
  await wait(3_000);

  const processes = app!.processes();
  const ids = Object.values(processes);
  const before = processorTime(ids);
  const begin = performance.now();
  await wait(idle * 1000);
  const percent = ((processorTime(ids) - before) / (performance.now() - begin)) * 100_000;
  console.log(`    Processor while idle: ${percent.toFixed(2)} % over ${idle} s`);

  const megabytes = Object.entries(processes).map(([name, id]) => [name, memory(id)] as const);
  const total = megabytes.reduce((sum, [, size]) => sum + size, 0);
  const parts = megabytes.map(([name, size]) => `${name} ${size.toFixed(0)}`).join(', ');
  console.log(`    Memory: ${total.toFixed(0)} MB (${parts})`);

  const connections = spawnSync('lsof', ['-nP', '-a', '-i', '-p', ids.join()], {
    encoding: 'utf8',
  });
  expect(connections.stdout).toBe('');
  expect(percent).toBeLessThan(limits.percent);
  expect(total).toBeLessThan(limits.megabytes);
});

/** How many seconds processes have kept the processor busy so far. */
function processorTime(ids: number[]): number {
  return run('ps', ['-o', 'time=', '-p', ids.join()])
    .trim()
    .split('\n')
    .map((time) => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0))
    .reduce((sum, seconds) => sum + seconds, 0);
}

/** How much memory a process takes, in MB. It is the number that Activity Monitor shows as well. */
function memory(id: number): number {
  const [, bytes] = /Footprint: (\d+) B/.exec(run('footprint', ['-f', 'bytes', `${id}`]))!;
  return Number(bytes) / 1024 ** 2;
}

/** In other languages, numbers would look different. */
const run = (program: string, options: string[]) =>
  execFileSync(program, options, { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
