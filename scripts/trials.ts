import { lineAt, withFault, type Fault } from './faults.ts';

/** A file with tests. */
export interface TestFile {
  /** Where it is, from the folder in which the command runs. */
  name: string;
  /** How long it takes. */
  seconds: number;
}

/** A fault in a file, and what the tests have made of it so far. */
export interface Trial extends Fault {
  file: string;
  /** What was in the file at the beginning. Somebody may go on writing in it. */
  code: string;
  /** The test files that get to it. */
  tests: TestFile[];
  /** How many of them have run with it, and have not noticed it. */
  done: number;
  /** The test that has noticed it. */
  noticedBy?: string;
  /** Whether a test took too long with it or broke down. Nobody knows what it would have said. */
  isUnclear?: boolean;
}

/** What is known about a fault by now. */
export function outcomeOf({ tests, done, noticedBy, isUnclear }: Trial) {
  if (noticedBy) return 'noticed';
  if (isUnclear) return 'unclear';
  return done < tests.length ? 'open' : 'missed';
}

/** Test files that take longer than so many seconds run on their own. */
const QUICK = 2;

/** Test files that run with a fault at one go. */
export interface Job {
  trial: Trial;
  tests: TestFile[];
}

/** What there is to do. Before any slow test file runs, every fault has met all of the quick ones. */
export function jobsFor(trials: Trial[]): Job[] {
  return trials
    .flatMap((trial) => {
      const { quick = [], slow = [] } = Object.groupBy(trial.tests, ({ seconds }) =>
        seconds > QUICK ? 'slow' : 'quick',
      );
      return [quick, ...slow.map((test) => [test])].map((tests) => ({ trial, tests }));
    })
    .filter(({ tests }) => tests.length > 0)
    .sort((a, b) => slowest(a.tests) - slowest(b.tests));
}

/** How many seconds the slowest of these files takes. */
export const slowest = (tests: TestFile[]): number =>
  Math.max(...tests.map(({ seconds }) => seconds));

/** Says which faults no test has noticed. A complete report also says what has noticed the others. */
export function reportOn(trials: Trial[], isComplete = false): string {
  const all = Map.groupBy(trials, outcomeOf);
  const { noticed = [], missed = [], unclear = [], open = [] } = Object.fromEntries(all);

  /** Shows a fault as in a diff. */
  const show = (trial: Trial, note: string) => {
    const { file, code, start, end, instead } = trial;
    return [
      `${file}:${lineAt(code, start)} (${note})`,
      `- ${lineOf(code, start, end)}`,
      `+ ${lineOf(withFault(code, trial), start, start + instead.length)}`,
    ].join('\n');
  };

  const section = (heading: string, trials: Trial[], noteOn: (trial: Trial) => string) =>
    trials.length > 0 ? [heading, ...trials.map((trial) => show(trial, noteOn(trial)))] : [];

  const places = [...Map.groupBy(open, ({ file }) => file)].map(([file, own]) => {
    return `${file}:${own.map(({ code, start }) => lineAt(code, start)).join(', ')}`;
  });
  return [
    `The tests notice ${noticed.length} of ${trials.length}.`,
    ...(isComplete ? noticed.map((trial) => show(trial, `noticed by ${trial.noticedBy}`)) : []),
    ...section(
      'They do not notice these:',
      missed,
      ({ tests }) => `test files that get there: ${tests.length}`,
    ),
    ...section(
      'With these, they take too long or break down:',
      unclear,
      () => 'not known whether they notice it',
    ),
    ...(places.length > 0
      ? ['The time is over. Not all tests have run with these:', places.join('\n')]
      : []),
  ].join('\n\n');
}

/** The line in which a part of the code is, or the first of them. */
function lineOf(code: string, start: number, end: number): string {
  const line = lineAt(code, start);
  return `${code.split('\n')[line - 1]!.trim()}${line < lineAt(code, end) ? ' …' : ''}`;
}
