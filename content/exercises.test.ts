import { expect, test } from 'vitest';
import { belongsTo, exercises } from '../src/practice/exercises';
import { puzzles } from './packs.test-support';

test('there are 23 exercises, in the order in which the app lists them', () => {
  const areas = exercises.map(({ area }) => area);
  expect(areas).toEqual([
    ...Array(8).fill('tactics'),
    ...Array(3).fill('calculation'),
    ...Array(6).fill('strategy'),
    ...Array(5).fill('endgame'),
    'opening',
  ]);
  expect(new Set(exercises.map(({ key }) => key)).size).toBe(23);
});

test.each(exercises)('there are enough puzzles for the exercise $key', (exercise) => {
  const mine = puzzles.filter((puzzle) => belongsTo(exercise, puzzle));
  expect(mine.length).toBeGreaterThanOrEqual(50);
});

test('every theme of an exercise is one that puzzles have', () => {
  const known = new Set(puzzles.flatMap(({ themes }) => themes));
  const themes = exercises.flatMap(({ themes = [] }) => themes);
  expect(themes.filter((theme) => !known.has(theme))).toEqual([]);
});

test('every mating pattern with a name belongs to the exercise on them', () => {
  const named = puzzles.flatMap(({ themes }) => themes).filter((theme) => /Mate$/.test(theme));
  const { themes } = exercises.find(({ key }) => key === 'matePatterns')!;
  expect([...new Set(named)].sort()).toEqual([...themes!].sort());
  expect(themes).toHaveLength(19);
});
