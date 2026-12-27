import { expect, test } from 'vitest';
import type { NewResult, Occasion } from '../progress/result';
import { assess } from '../rating/rating';
import { firstAttempts, outcomeOf, playedRounds } from './played';

const result = (occasion: Occasion, id: string, solved = true, rating = 1500): NewResult => ({
  ...occasion,
  puzzle: { id, rating, deviation: 80, area: 'tactics' },
  solved,
  duration: 5000,
});
const test1: Occasion = { kind: 'test', round: 'test', selfAssessment: 1300 };
const mixed: Occasion = { kind: 'mixed', round: 'mixed' };
const fork: Occasion = { kind: 'exercise', round: 'practice', exercise: 'fork' };

test('rounds are told apart by their ids, and free practice belongs to none', () => {
  const results = [
    result(test1, 'a'),
    result({ kind: 'free' }, 'b'),
    result(mixed, 'c'),
    // On another device, the test went on in the meantime.
    result(test1, 'd'),
    result(fork, 'e'),
    result(mixed, 'f'),
  ];
  expect(playedRounds(results)).toEqual([
    { ...test1, results: [results[0], results[3]], end: 4 },
    { ...mixed, results: [results[2], results[5]], end: 6 },
    { ...fork, results: [results[4]], end: 5 },
  ]);
  expect(playedRounds([])).toEqual([]);
});

test('in a test, only the first attempt at a puzzle counts', () => {
  const free: Occasion = { kind: 'free' };
  const results = [
    result(test1, 'a', false),
    result(test1, 'b'),
    result({ kind: 'test', round: 'another test' }, 'a'),
    result(free, 'a'),
    result(free, 'a'),
  ];
  const again = result(test1, 'a');
  expect(firstAttempts([...results, again])).toEqual(results);
  expect(outcomeOf('test', [results[0]!, again, ...results])).toMatchObject({
    solved: 1,
    count: 2,
  });
});

test('the outcome of a round is what it changed, whatever came after it', () => {
  const before = [result(test1, 'a'), result(test1, 'b', false)];
  const round = [result(mixed, 'c'), result(mixed, 'd'), result(mixed, 'e', false, 1700)];
  const later = [result({ kind: 'mixed', round: 'later' }, 'f', false, 900)];
  expect(outcomeOf('mixed', [...before, ...round, ...later])).toEqual({
    solved: 2,
    count: 3,
    before: assess(before),
    after: assess([...before, ...round]),
  });
  expect(outcomeOf('unknown', before)).toBeUndefined();
});
