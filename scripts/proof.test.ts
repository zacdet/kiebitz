import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it, vi } from 'vitest';

// Most of the time, these tests wait for others, so they may as well do so side by side.
const test = it.concurrent;
vi.setConfig({ testTimeout: 120_000 });

const command = join(import.meta.dirname, 'proof.ts');
let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'freibauer-'));
  return () => rm(root, { recursive: true });
});

/** A small program, of which the tests notice only a part. */
const program = {
  'vite.config.js': 'export default { test: { globals: true } };\n',
  'half.ts': `export const half = (n: number) => (n > 0 ? n / 2 : 0);

/** Nobody tests this one. */
export function twice(n: number): number {
  return n * 2;
}
`,
  'half.test.ts': `import { half } from './half';

test('half of four', () => expect(half(4)).toBe(2));
`,
  'sum.ts': `export function sum(to: number): number {
  let all = 0;
  for (let i = 1; i <= to; i++) all += i;
  return all;
}
`,
  'sum.test.ts': `import { sum } from './sum';

test('the sum up to three', () => expect(sum(3)).toBe(6));
`,
};

/** With this one, the test would run for ever. */
const endless = { file: 'sum.ts', place: 'i++', instead: 'i--' };

/** A folder with the program and these files, all of them committed. */
async function folderWith(files: Record<string, string> = {}): Promise<string> {
  const folder = await mkdtemp(join(root, 'program-'));
  for (const [name, text] of Object.entries({ ...program, ...files })) {
    await writeFile(join(folder, name), text);
  }
  git(folder, 'init', '--quiet', '--initial-branch=main');
  commit(folder);
  return folder;
}

function commit(folder: string): void {
  git(folder, 'add', '.');
  git(folder, '-c', 'user.name=a', '-c', 'user.email=a@b.c', 'commit', '--quiet', '-m', 'All');
}

const git = (folder: string, ...args: string[]) =>
  execFileSync('git', args, { cwd: folder, encoding: 'utf8' });

/** What the command says there, and whether it could do its work. */
async function proof(folder: string, ...args: string[]) {
  const changes = () => git(folder, 'status', '--porcelain') + git(folder, 'diff');
  const before = changes();
  const temp = await mkdtemp(join(root, 'temp-'));
  const options = { cwd: folder, env: { ...process.env, TMPDIR: temp } };
  const answer = await new Promise<{ said: string; worked: boolean }>((done) => {
    execFile(process.execPath, [command, ...args], options, (error, stdout, stderr) =>
      done({ said: stdout + stderr, worked: !error }),
    );
  });
  expect(await readdir(temp), 'it cleans up').toEqual([]);
  expect(changes(), 'it leaves the files alone').toBe(before);
  return answer;
}

/** What it says to somebody’s own faults. */
async function proofOf(faults: object[], files: object = {}, ...args: string[]) {
  const folder = await folderWith({ 'faults.json': JSON.stringify(faults), ...files });
  return proof(folder, '--faults', 'faults.json', ...args);
}

test('it names the faults that no test notices', async () => {
  const folder = await folderWith();
  // Git still knows them, but they are gone.
  await rm(join(folder, 'sum.ts'));
  await rm(join(folder, 'sum.test.ts'));
  expect(await proof(folder, '.')).toEqual({
    worked: true,
    said: `\
Faults: 3, test files that get to them: 1

The tests notice 1 of 3.

They do not notice these:

half.ts:1 (test files that get there: 1)
- export const half = (n: number) => (n > 0 ? n / 2 : 0);
+ export const half = (n: number) => (n >= 0 ? n / 2 : 0);

half.ts:5 (test files that get there: 0)
- return n * 2;
+ return n / 2;
`,
  });
});

test('it takes the files that are different from `main`', async () => {
  const folder = await folderWith({
    'vite.config.js': `const isSvelte = (id) => id.endsWith('.svelte');
const svelte = { name: 'svelte', transform: (_, id) => (isSvelte(id) ? 'export {}' : undefined) };
const test = { globals: true, include: ['*.test.ts'], setupFiles: './start.ts' };
export default { plugins: [svelte], test };
`,
  });
  git(folder, 'switch', '--quiet', '--create', 'other');
  await writeFile(join(folder, 'half.ts'), 'export const half = (n: number) => n / 2;\n');
  commit(folder);
  await writeFile(join(folder, 'Größe.svelte'), '<script>let isNew = true;</script>\n');
  // In all but the first two of these, no fault is worth knowing.
  for (const name of ['größe', 'start', 'a.checks', 'a.d', 'a.spec', 'a.test-support']) {
    await writeFile(join(folder, `${name}.ts`), 'export const isNew = true;\n');
  }
  await writeFile(
    join(folder, 'größe.test.ts'),
    `import { writeFileSync } from 'node:fs';
import './größe';
import './Größe.svelte';

const text = '// A new idea\\nexport const isNew = true;';
test('somebody goes on writing', () => writeFileSync('größe.ts', text));
`,
  );
  expect(await proof(folder)).toEqual({
    worked: true,
    said: `\
Faults: 3, test files that get to them: 3

The tests notice 1 of 3.

They do not notice these:

größe.ts:1 (test files that get there: 1)
- export const isNew = true;
+ export const isNew = false;

start.ts:1 (test files that get there: 3)
- export const isNew = true;
+ export const isNew = false;

Unit tests say nothing about these: Größe.svelte
`,
  });
});

test('it tries out faults of one’s own, and says which test has noticed them', async () => {
  const faults = [
    { file: 'sum.ts', place: 'i <= to', instead: 'i < to' },
    { file: './sum.ts', place: 'let all = 0', instead: 'let all = -0' },
    { file: 'sum.ts', place: 'return all', instead: 'void Promise.reject(); return all' },
    { file: 'vite.config.js', place: 'true', instead: '!false' },
  ];
  expect(await proofOf(faults)).toEqual({
    worked: true,
    said: `\
Faults: 3, test files that get to them: 1

The tests notice 2 of 3.

sum.ts:3 (noticed by sum.test.ts: the sum up to three)
- for (let i = 1; i <= to; i++) all += i;
+ for (let i = 1; i < to; i++) all += i;

sum.ts:4 (noticed by an error that belongs to no test)
- return all;
+ void Promise.reject(); return all;

They do not notice these:

sum.ts:2 (test files that get there: 1)
- let all = 0;
+ let all = -0;

Unit tests say nothing about these: vite.config.js
`,
  });
});

test.each([
  ['is not there', 'half.ts', 'n / 3', '“n / 3” is not there'],
  ['is there twice', 'half.ts', 'n:', '“n:” is there 2 times: in lines 1, 4'],
  ['is in a Svelte file', 'Half.svelte', 'n', 'What goes wrong there only shows in the browser'],
])('it does not start if the place of a fault %s', async (_, file, place, why) => {
  const faults = [
    { file: 'sum.ts', place: 'i <= to', instead: 'i < to' },
    { file, place, instead: '' },
  ];
  expect(await proofOf(faults)).toEqual({ worked: false, said: `${file}: ${why}\n` });
});

test.each([
  ['fail', "test('four', () => expect(half(4)).toBe(3));", ': four'],
  [
    'would save something',
    "test('four', () => expect(half(4)).toMatchInlineSnapshot());",
    ': four',
  ],
  ['are not there', 'half(4);', ''],
])('it does not start with tests that %s', async (_, text, name) => {
  const tests = { 'half.test.ts': `import { half } from './half';\n\n${text}\n` };
  expect(await proof(await folderWith(tests), 'half.ts')).toEqual({
    worked: false,
    said: `The tests fail without any fault: half.test.ts${name}\n`,
  });
});

test('it does not start if the tests cannot run', async () => {
  const folder = await folderWith({ 'vite.config.js': "throw new Error('Nothing works');\n" });
  expect(await proof(folder, 'half.ts')).toEqual({
    worked: false,
    said: expect.stringMatching(/^The tests cannot run\. [^]*Nothing works/),
  });
});

test('it does not take it for noticed if a test is skipped, takes too long or breaks down', async () => {
  const kill = "process.kill(process.pid, 'SIGKILL');";
  const faults = [
    { file: 'half.ts', place: 'n / 2', instead: 'n' },
    endless,
    { file: 'sum.ts', place: 'i <= to', instead: 'i < to' },
    { file: 'sum.ts', place: 'return all;', instead: `${kill} return all;` },
  ];
  const tests = {
    'half.test.ts': `import { half } from './half';

test.skipIf(half(4) !== 2)('half of four', () => {});
`,
    // Without a fault, this one is done long before its time is over.
    'sum.test.ts': `import { sum } from './sum';

const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
test('in time', async () => await wait(sum(3) === 6 ? 0 : 6), 3000);
`,
  };
  expect(await proofOf(faults, tests)).toEqual({
    worked: true,
    said: `\
Faults: 4, test files that get to them: 2

The tests notice 0 of 4.

They do not notice these:

half.ts:1 (test files that get there: 1)
- export const half = (n: number) => (n > 0 ? n / 2 : 0);
+ export const half = (n: number) => (n > 0 ? n : 0);

With these, they take too long or break down:

sum.ts:3 (not known whether they notice it)
- for (let i = 1; i <= to; i++) all += i;
+ for (let i = 1; i <= to; i--) all += i;

sum.ts:3 (not known whether they notice it)
- for (let i = 1; i <= to; i++) all += i;
+ for (let i = 1; i < to; i++) all += i;

sum.ts:4 (not known whether they notice it)
- return all;
+ ${kill} return all;
`,
  });
});

test('it says what it had no time for', async () => {
  // The longer a test takes, the longer the command waits for it: here until the time is over.
  const slow = program['sum.test.ts'].replace(
    '() =>',
    'async () => await new Promise((done) => setTimeout(done, 3000)) ??',
  );
  expect(await proofOf([endless], { 'sum.test.ts': slow }, '--minutes', '0.4')).toEqual({
    worked: true,
    said: `\
Faults: 1, test files that get to them: 1

The tests notice 0 of 1.

The time is over. Not all tests have run with these:

sum.ts:3
`,
  });
});

test('it leaves nothing behind when it is stopped', async ({ expect, onTestFinished }) => {
  const folder = await folderWith({ 'faults.json': JSON.stringify([endless]) });
  const temp = await mkdtemp(join(root, 'temp-'));
  const child = spawn(process.execPath, [command, '--faults', 'faults.json'], {
    cwd: folder,
    env: { ...process.env, TMPDIR: temp },
    // In a group of its own, so that nothing it starts can hide.
    detached: true,
  });
  const group = () =>
    execFileSync('ps', ['-A', '-o', 'pgid='], { encoding: 'utf8' })
      .split('\n')
      .filter((id) => Number(id) === child.pid);
  onTestFinished(() => void (group().length > 0 && process.kill(-child.pid!, 'SIGKILL')));
  // The first thing it says is that the tests have run without any fault.
  await once(child.stdout, 'data');
  // Now they run with the one that never comes to an end, and need the folder again.
  await expect.poll(() => readdir(temp), { timeout: 30_000 }).not.toEqual([]);
  child.kill('SIGINT');
  await once(child, 'exit');
  await expect.poll(group, { timeout: 30_000 }).toEqual([]);
  expect(await readdir(temp)).toEqual([]);
  expect(git(folder, 'status', '--porcelain')).toBe('');
});
