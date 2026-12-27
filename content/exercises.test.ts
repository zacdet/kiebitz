import { expect, test } from 'vitest';
import type { Puzzle } from '../src/exercise/puzzle';
import { belongsTo, exercises, type ExerciseKey } from '../src/practice/exercises';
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

const has =
  (theme: RegExp) =>
  ({ themes }: Puzzle) =>
    themes.some((name) => theme.test(name));

/** Which puzzles belong to an exercise, from the table in the ticket and not from the app. */
const wanted: Record<ExerciseKey, (puzzle: Puzzle) => boolean> = {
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

const ids = (puzzles: readonly Puzzle[]) => puzzles.map(({ id }) => id);
