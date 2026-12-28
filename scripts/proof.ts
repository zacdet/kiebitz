/**
 * Tests the tests: puts small faults into the code, each in a run of its own, and says which of them
 * no test notices. The files stay as they are.
 *
 *     pnpm proof                          the files that have changed since the branch left `main`
 *     pnpm proof src/why/gain.ts          these files or folders
 *     pnpm proof --faults my-faults.json  faults of your own
 *     pnpm proof --minutes 10             how long it may take, instead of 5 minutes
 *
 * A fault of your own is a text that is in the file exactly once, and what is to stand there instead:
 *
 *     [{ "file": "src/why/gain.ts", "place": ">= ENOUGH", "instead": "> ENOUGH" }]
 *
 * Svelte files get no faults, because what goes wrong there only shows in the browser.
 */
import { execFileSync, fork } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { faultAt, findFaults, withCheckpoints, withFault, type Fault } from './faults.ts';
import type { Message, Order, Result } from './proof-run.ts';
import { jobsFor, outcomeOf, reportOn, slowest, type Job, type Trial } from './trials.ts';

/** Two cores stay free for whoever works on the computer meanwhile. */
const AT_ONCE = Math.max(1, availableParallelism() - 2);

type FaultInFile = Fault & Pick<Trial, 'file' | 'code'>;

/** What a process has said until it ended. */
interface Said extends Result {
  loaded: string[];
  /** Whether it was stopped because the time was over. */
  isOver: boolean;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { faults: { type: 'string' }, minutes: { type: 'string', default: '5' } },
});
const deadline = Date.now() + Number(values.minutes) * 60_000;

try {
  const own = values.faults === undefined ? undefined : ownFaults(values.faults);
  const files = own ? [...new Set(own.map(({ file }) => file))] : chosenFiles();
  if (files.length === 0) throw new Error('There is no code here to put a fault into');
  const { trials, others } = await findTests(files, own ?? files.flatMap(faultsIn));
  const tests = new Set(trials.flatMap(({ tests }) => tests));
  console.log(`Faults: ${trials.length}, test files that get to them: ${tests.size}\n`);
  await tryAll(trials);
  // Whoever has thought up a fault wants to know which test has noticed it.
  console.log(reportOn(trials, !!own));
  if (others.length > 0) console.log(`\nUnit tests say nothing about these: ${others.join(', ')}`);
} catch (error) {
  console.error((error as Error).message);
  // The processes with tests end together with this one.
  process.exit(1);
}

/** What somebody has named, or what is different from `main`, but only the code itself. */
function chosenFiles(): string[] {
  const untracked = ['ls-files', '--others', '--exclude-standard'];
  const files =
    positionals.length > 0
      ? git(...untracked, '--cached', '--error-unmatch', '--', ...positionals)
      : [
          ...git('diff', '--name-only', '--relative', '--diff-filter=d', base()),
          ...git(...untracked),
        ];
  const isCode = (file: string) =>
    /\.(ts|svelte)$/.test(file) && !/\.(test|test-support|checks|spec|d)\.ts$/.test(file);
  return files.filter((file) => isCode(file) && existsSync(file));
}

/** The commit on `main` from which this branch has started. */
function base(): string {
  const mains = git(
    'for-each-ref',
    '--format=%(refname)',
    'refs/heads/main',
    'refs/remotes/origin/main',
  );
  return git('merge-base', 'HEAD', mains.at(-1)!)[0]!;
}

/** The lines that git answers. */
function git(...args: string[]): string[] {
  // Without this option, it writes a name such as “größe.ts” in another way.
  const answer = execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8' });
  return answer.split('\n').filter(Boolean);
}

function faultsIn(file: string): FaultInFile[] {
  if (isSvelte(file)) return [];
  const code = textOf(file);
  return findFaults(code).map((fault) => ({ ...fault, file, code }));
}

function isSvelte(file: string): boolean {
  return file.endsWith('.svelte');
}

/** The faults that somebody has written down. */
function ownFaults(list: string): FaultInFile[] {
  const faults = JSON.parse(textOf(list)) as Record<string, string>[];
  return faults.map(({ file: path = '', place = '', instead = '' }) => {
    // One file may be there as `half.ts` and as `./half.ts`.
    const file = relative('', path);
    if (isSvelte(file)) throw new Error(`${file}: What goes wrong there only shows in the browser`);
    try {
      const code = textOf(file);
      return { ...faultAt(code, place, instead), file, code };
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`, { cause: error });
    }
  });
}

function textOf(file: string): string {
  return readFileSync(file, 'utf8');
}

/** Runs the tests without any fault, to see which of them get to which place. */
async function findTests(files: string[], faults: FaultInFile[]) {
  const code = Object.fromEntries(
    files.map((file) => {
      const own = faults.filter((fault) => fault.file === file);
      // It is scripts/proof-checkpoints.ts that reads them.
      const callFor = (i: number) =>
        `(globalThis.checkpoints ??= new Set()).add(${faults.indexOf(own[i]!)})`;
      const text = own[0] ? withCheckpoints(own[0].code, own, callFor) : textOf(file);
      return [resolve(file), text];
    }),
  );
  const said = await run({ code });
  if (said.isOver) throw new Error('The time was over before the tests had run without any fault');
  if (said.trouble) throw new Error(`The tests cannot run. ${said.trouble}`);
  const problem = problemIn(said);
  if (problem) throw new Error(`The tests fail without any fault: ${problem}`);
  const trials = faults.map((fault, i): Trial => {
    return { ...fault, tests: said.ran.filter(({ reached }) => reached.includes(i)), done: 0 };
  });
  const isLoaded = (file: string) => said.loaded.includes(resolve(file));
  return {
    trials: trials.filter(({ file }) => isLoaded(file)),
    /** The files of which the tests can say nothing. */
    others: files.filter((file) => isSvelte(file) || !isLoaded(file)),
  };
}

/** What has gone wrong with the tests, if anything. */
function problemIn({ ran, hasError }: Result): string | undefined {
  const failed = ran.filter(({ state }) => state === 'failed');
  if (failed.length === 0) return hasError ? 'an error that belongs to no test' : undefined;
  return failed.map(({ name, failed }) => [name, failed].filter(Boolean).join(': ')).join('\n');
}

/** Tries out the faults until there is none left or the time is over. */
async function tryAll(trials: Trial[]): Promise<void> {
  const jobs = jobsFor(trials);
  const work = async () => {
    for (let job = jobs.shift(); job && Date.now() < deadline; job = jobs.shift()) {
      if (outcomeOf(job.trial) === 'open') await tryOut(job);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
}

/** Runs some of the tests that get to a fault, together with this fault. */
async function tryOut({ trial, tests }: Job): Promise<void> {
  const { file, code } = trial;
  const said = await run(
    {
      code: { [resolve(file)]: withFault(code, trial) },
      tests: tests.map(({ name }) => resolve(name)),
    },
    // Even on a busy computer, none of them needs as long as that.
    10 + 5 * slowest(tests),
  );
  if (said.isOver) return;
  if (said.trouble || said.ran.some(({ isLate }) => isLate)) {
    trial.isUnclear = true;
    return;
  }
  if (said.loaded.length === 0) throw new Error(`${file}: the tests have not loaded it`);
  // Another test may have noticed it in the meantime.
  trial.noticedBy ??= problemIn(said);
  if (trial.noticedBy) return;
  if (said.ran.length < tests.length) throw new Error(`${file}: some of its tests are gone`);
  trial.done += tests.length;
}

/**
 * Runs tests with other code. They are stopped when the time is over, or when they have loaded it and
 * there is nothing new for so many seconds.
 */
function run(order: Order, patience?: number): Promise<Said> {
  const child = fork(`${import.meta.dirname}/proof-run.ts`, {
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
  const said: Said = { loaded: [], ran: [], hasError: false, isOver: false };
  // It ends as soon as nobody listens to it any more.
  const stop = () => child.connected && child.disconnect();
  const end = setTimeout(() => {
    said.isOver = true;
    stop();
  }, deadline - Date.now());
  let limit: NodeJS.Timeout | undefined;
  let complaint = '';
  child.stderr!.on('data', (text) => (complaint += text));
  let hasResult = false;
  child.on('message', (message: Message) => {
    clearTimeout(limit);
    if (patience) limit = setTimeout(stop, patience * 1000);
    if ('loaded' in message) said.loaded.push(message.loaded);
    if ('ran' in message) {
      hasResult = true;
      Object.assign(said, message);
    }
  });
  child.send(order);
  return new Promise((done) => {
    child.on('exit', () => {
      clearTimeout(end);
      clearTimeout(limit);
      if (!hasResult) said.trouble = complaint || 'They have not come to an end.';
      done(said);
    });
  });
}
