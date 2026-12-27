import { expect, test } from 'vitest';
import type { Recorded } from '../progress/progress';
import type { Occasion } from '../progress/result';
import { dueNow, mistakes } from './mistakes';
import { attempt, DAY, START } from './results.test-support';

/** The puzzles that come again on this day. */
const due = (results: Recorded[], days: number) =>
  dueNow(mistakes(results), START + days * DAY).map(({ id }) => id);

const occasions: Occasion[] = [
  { kind: 'test', round: 'a' },
  { kind: 'mixed', round: 'a' },
  { kind: 'exercise', round: 'a', exercise: 'punish' },
  { kind: 'exercise', round: 'a', exercise: 'mistakes' },
];
const free: Occasion = { kind: 'free' };

test.each(occasions)(
  'what was missed comes again after three days: $kind $exercise',
  (occasion) => {
    const missed = attempt('a', false, 0, { occasion });
    expect(mistakes([missed])).toHaveLength(1);
    expect(due([missed], 2.999)).toEqual([]);
    expect(due([missed], 3)).toEqual(['a']);
    expect(due([missed], 300), 'until it is solved').toEqual(['a']);
  },
);

test.each([...occasions, free])('once it is solved, it is gone: $kind $exercise', (occasion) => {
  const results = [
    attempt('a', false, 0),
    attempt('b', false, 0),
    attempt('a', true, 1, { occasion }),
  ];
  expect(mistakes(results)).toHaveLength(1);
  expect(due(results, 10)).toEqual(['b']);
});

test('free solving has puzzles for everybody, so what was missed there does not come again', () => {
  expect(mistakes([attempt('a', false, 0, { occasion: free })])).toEqual([]);
  // Whatever is on the list already stays there, and does not have to wait any longer.
  const results = [attempt('a', false, 0), attempt('a', false, 2, { occasion: free })];
  expect(due(results, 3)).toEqual(['a']);
});

test('what was solved right away never comes again', () => {
  expect(mistakes([attempt('a', true, 0)])).toEqual([]);
});

test('what was missed once more waits for another three days', () => {
  const results = [attempt('a', false, 0), attempt('a', false, 3)];
  expect(mistakes(results), 'only once').toHaveLength(1);
  expect(due(results, 5.999)).toEqual([]);
  expect(due(results, 6)).toEqual(['a']);
});

test('the easiest comes first, whenever it was missed', () => {
  const results = [
    attempt('hard', false, 0, { rating: 1900 }),
    attempt('easy', false, 1, { rating: 900 }),
    attempt('middle', false, 0, { rating: 1400 }),
  ];
  expect(due(results, 9)).toEqual(['easy', 'middle', 'hard']);
});

test('the list keeps the 50 latest mistakes, and what drops out does not come back', () => {
  const missed = Array.from({ length: 50 }, (_, i) => attempt(`${i}`, false, i / 100));
  expect(due(missed, 9)).toHaveLength(50);

  const oneMore = [...missed, attempt('one more', false, 1)];
  expect(due(oneMore, 9)).toHaveLength(50);
  expect(due(oneMore, 9)).toContain('one more');
  expect(due(oneMore, 9)).not.toContain('0');

  const solved = [...oneMore, attempt('one more', true, 4)];
  expect(due(solved, 9)).toHaveLength(49);
  expect(due(solved, 9)).not.toContain('0');
});

test('whoever misses the oldest one again keeps it', () => {
  const missed = Array.from({ length: 50 }, (_, i) => attempt(`${i}`, false, i / 100));
  const results = [...missed, attempt('0', false, 1), attempt('one more', false, 2)];
  expect(due(results, 9)).toContain('0');
  expect(due(results, 9)).not.toContain('1');
});
