import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Puzzle } from '../src/exercise/puzzle';
import names from '../src/i18n/en/why';
import { belongsTo, exercises, type ExerciseKey } from '../src/practice/exercises';
import { exerciseRound } from '../src/practice/rounds';
import { mainTheme } from '../src/why/themes';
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
  expect(readFileSync('README.md', 'utf8')).toContain('23 exercises');
});

type Kind = Pick<Puzzle, 'area' | 'themes'>;

const has =
  (theme: RegExp) =>
  ({ themes }: Kind) =>
    themes.some((name) => theme.test(name));

/** Which puzzles belong to an exercise, from the table in the ticket and not from the app. */
const wanted: Record<ExerciseKey, (puzzle: Kind) => boolean> = {
  punish: has(/^(hanging|trapped)Piece$/),
  doubleAttack: has(/^(fork|discoveredAttack|doubleCheck)$/),
  pinAndSkewer: has(/^(pin|skewer)$/),
  removeDefender: has(/^(capturingDefender|deflection|interference)$/),
  sacrifice: has(/^(sacrifice|attraction|clearance)$/),
  // Those with a name, like "backRankMate", and not "mate" or "mateIn2"
  matePatterns: has(/Mate$/),
  kingAttack: has(/^(kingsideAttack|exposedKing)$/),
  defence: has(/^(defensiveMove|equality)$/),

  longLines: has(/^(long|veryLong)$/),
  quietMoves: has(/^(intermezzo|quietMove)$/),
  noHint: ({ area }) => area !== 'strategy',

  space: has(/^(space|centreControl)$/),
  development: has(/^(development|initiative)$/),
  coordination: has(/^coordination$/),
  restriction: has(/^(restriction|prophylaxis)$/),
  trading: has(/^(trading|fixingStructure)$/),
  kingSafety: has(/^kingSafety$/),

  pawnEndgames: has(/^pawnEndgame$/),
  rookEndgames: has(/^rookEndgame$/),
  minorPieceEndgames: has(/^(bishop|knight)Endgame$/),
  queenEndgames: has(/^queenEndgame$/),
  zugzwang: has(/^zugzwang$/),

  openingTactics: has(/^openingTags$/),
};

test.each(exercises)('$key has all puzzles that belong to it, and enough of them', (exercise) => {
  const mine = puzzles.filter((puzzle) => belongsTo(exercise, puzzle));
  expect(ids(mine)).toEqual(ids(puzzles.filter(wanted[exercise.key])));
  expect(mine.length).toBeGreaterThanOrEqual(50);
  if (exercise.area === 'strategy' || exercise.area === 'endgame') {
    // Nobody looks for them anywhere else.
    expect(mine.filter(({ area }) => area !== exercise.area)).toEqual([]);
  }
});

test('every theme of an exercise is one that puzzles have', () => {
  const known = new Set(puzzles.flatMap(({ themes }) => themes));
  const themes = exercises.flatMap(({ themes = [] }) => themes);
  expect(themes.filter((theme) => !known.has(theme))).toEqual([]);
});

/** There is no name for what the player practises, such as that a solution is long. */
const nameless: ExerciseKey[] = ['matePatterns', 'longLines', 'openingTactics'];

/** Their own theme only names the material, and that explains nothing. */
const onMaterial: ExerciseKey[] = [
  'pawnEndgames',
  'rookEndgames',
  'minorPieceEndgames',
  'queenEndgames',
];

test.each(exercises.filter(({ key }) => !onMaterial.includes(key)))(
  '$key names a theme of its own after a puzzle, if it has any',
  (exercise) => {
    const { key, area } = exercise;
    const { practised } = exerciseRound(exercise, 'a round');
    const isOwn = (theme: string) => wanted[key]({ area, themes: [theme] });
    const nameable = puzzles
      .filter(wanted[key])
      .filter(({ themes }) => themes.some((theme) => theme in names && isOwn(theme)));
    expect(nameable.length > 0).toBe(!nameless.includes(key));
    const wrong = nameable.filter(({ themes }) => {
      const theme = mainTheme(themes, practised)!;
      return !themes.includes(theme) || !isOwn(theme);
    });
    expect(ids(wrong)).toEqual([]);
  },
);

test.each(exercises.filter(({ key }) => onMaterial.includes(key)))(
  '$key names the theme that says most after a puzzle, and not the material',
  (exercise) => {
    const { practised } = exerciseRound(exercise, 'a round');
    const wrong = puzzles
      .filter(wanted[exercise.key])
      .filter(({ themes }) => mainTheme(themes, practised) !== mainTheme(themes));
    expect(ids(wrong)).toEqual([]);
  },
);

const ids = (puzzles: readonly Puzzle[]) => puzzles.map(({ id }) => id);
