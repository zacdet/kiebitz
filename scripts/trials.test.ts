import { expect, test } from 'vitest';
import { faultAt } from './faults.ts';
import { jobsFor, outcomeOf, reportOn, type Trial } from './trials.ts';

const quick = { name: 'quick.test.ts', seconds: 0.1 };
const longer = { name: 'longer.test.ts', seconds: 1 };
const slow = { name: 'slow.test.ts', seconds: 5 };
const slower = { name: 'slower.test.ts', seconds: 9 };

const code = `const a = 1;
const b = 2;
const c = [
  3,
];
const d = 4;
const e = 5;
`;

/** A fault that has something else instead of a text, and what the tests have made of it. */
const trial = (place: string, instead: string, soFar: Partial<Trial> = {}): Trial => ({
  ...faultAt(code, place, instead),
  file: 'a.ts',
  code,
  tests: [quick, slow],
  done: 0,
  ...soFar,
});

test('before any slow test file runs, every fault has met all of the quick ones', () => {
  const one = trial('1', '0', { tests: [slow, longer, quick, slower] });
  const two = trial('2', '0', { tests: [quick, slow] });
  const none = trial('4', '0', { tests: [] });
  expect(jobsFor([one, two, none])).toEqual([
    { trial: two, tests: [quick] },
    { trial: one, tests: [longer, quick] },
    { trial: one, tests: [slow] },
    { trial: two, tests: [slow] },
    { trial: one, tests: [slower] },
  ]);
});

test('a fault counts as noticed as soon as one test has noticed it', () => {
  expect(outcomeOf(trial('1', '0', { noticedBy: 'a test', isUnclear: true }))).toBe('noticed');
  expect(outcomeOf(trial('1', '0', { isUnclear: true }))).toBe('unclear');
  expect(outcomeOf(trial('1', '0', { done: 1 }))).toBe('open');
  expect(outcomeOf(trial('1', '0', { done: 2 }))).toBe('missed');
  expect(outcomeOf(trial('1', '0', { tests: [] }))).toBe('missed');
});

test('the report tells apart what the tests have made of the faults', () => {
  const trials = [
    trial('1', '0', { noticedBy: 'quick.test.ts: one' }),
    trial('b = 2', 'b =\n  0', { done: 2 }),
    trial('[\n  3,\n]', '[]', { isUnclear: true }),
    trial('4', '0'),
    trial('5', '0', { done: 1 }),
  ];
  const others = `

They do not notice these:

a.ts:2 (test files that get there: 2)
- const b = 2;
+ const b = …

With these, they take too long or break down:

a.ts:3 (not known whether they notice it)
- const c = [ …
+ const c = [];

The time is over. Not all tests have run with these:

a.ts:6, 7`;
  expect(reportOn(trials)).toBe(`The tests notice 1 of 5.${others}`);
  expect(reportOn(trials, true)).toBe(`\
The tests notice 1 of 5.

a.ts:1 (noticed by quick.test.ts: one)
- const a = 1;
+ const a = 0;${others}`);
});

test('the report says no more than there is to say', () => {
  expect(reportOn([trial('1', '0', { noticedBy: 'a test' })])).toBe('The tests notice 1 of 1.');
});
