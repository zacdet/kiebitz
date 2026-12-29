import { describe, expect, test } from 'vitest';
import { exercises } from '../practice/exercises';
import type { Area } from '../progress/result';
import { randomNumbers } from '../rating/simulated-player';
import { fullSupply } from '../session/play.test-support';
import { playWeeks, type Strength } from './simulated-weeks';
import type { Suggestion } from './suggestion';

/** Equally strong everywhere, except in one area. */
const player =
  (strength: number, weak?: Area, by = 0): Strength =>
  (area) =>
    area === weak ? strength - by : strength;

const weak = player(1500, 'endgame', 200);
/** Has caught up after twelve rounds. */
const improving: Strength = (area, round) => (round < 12 ? weak(area, round) : 1500);
const even = player(1500);
const beginner = player(1000, 'calculation', 150);

/** What the start page suggests in 40 rounds, and between them. */
const suggestionsFor = (strength: Strength) =>
  playWeeks(strength, 40, randomNumbers(1), fullSupply);

const isExercise = (suggestion: Suggestion) => suggestion.kind === 'exercise';

describe.each([
  ['a weakness', weak],
  ['a weakness they catch up on', improving],
  ['no differences', even],
  ['a rating below 1200', beginner],
])('40 rounds of players with %s', async (_, strength) => {
  const all = await suggestionsFor(strength);
  const suggestions = all.filter(({ kind }) => kind !== 'game');
  const practice = suggestions.filter(({ kind }) => kind === 'mistakes' || kind === 'exercise');
  const others = practice.filter(isExercise);

  test('after every three rounds, it is a game', () => {
    expect(suggestions).toHaveLength(40);
    expect(all.map(({ kind }) => kind === 'game')).toEqual(all.map((_, i) => i % 4 === 3));
  });

  test('after the test, practice and mixed rounds take turns', () => {
    const [first, ...rest] = suggestions;
    expect(first!.kind).toBe('test');
    expect(rest.map(({ kind }) => kind === 'mixed')).toEqual(rest.map((_, i) => i % 2 === 1));
  });

  test('once there are enough mistakes, they are every second practice', () => {
    const areMistakes = practice.map(({ kind }) => kind === 'mistakes');
    const since = areMistakes.slice(areMistakes.indexOf(true));
    expect(since.length).toBeGreaterThan(10);
    expect(since).toEqual(since.map((_, i) => i % 2 === 0));
  });

  test('strategy is every third of the others, unless its puzzles do not suit', () => {
    const areStrategy = others.map(({ area }) => area === 'strategy');
    expect(areStrategy).toEqual(others.map((_, i) => strength !== beginner && i % 3 === 2));
  });

  test('all exercises of an area take turns', () => {
    for (const [area, suggested] of Map.groupBy(others, ({ area }) => area)) {
      const times = exercises
        .filter((exercise) => exercise.area === area)
        .map(({ key }) => suggested.filter(({ exercise }) => exercise === key).length);
      expect(Math.max(...times) - Math.min(...times), area).toBeLessThanOrEqual(1);
    }
  });
});

test('a weakness gets most of the exercises', async () => {
  const compared = (await suggestionsFor(weak))
    .filter(isExercise)
    .filter(({ area }) => area !== 'strategy');
  const mine = compared.filter(({ area }) => area === 'endgame');
  expect(mine.length / compared.length).toBeGreaterThan(0.8);
});

test('whoever does well at a weakness gets something else for once', async () => {
  const suggestions = (await suggestionsFor(improving)).filter(isExercise);
  const change = suggestions.filter(({ why }) => why === 'change');
  expect(change.length).toBeGreaterThan(0);
  expect(change[0]).toMatchObject({ from: 'endgame' });
});
