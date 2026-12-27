import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';
import { calculation } from './calculation';
import { endgame } from './endgame';
import { opening } from './opening';
import { strategy } from './strategy';
import { tactics } from './tactics';

/** What the board shows before each exercise. */
export const demos: Record<ExerciseKey, Demo> = {
  ...tactics,
  ...calculation,
  ...strategy,
  ...endgame,
  ...opening,
};
