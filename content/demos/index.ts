import type { Demo } from '../../src/exercise/demo';
import type { ExerciseKey } from '../../src/practice/exercises';
import { endgame } from './endgame';
import { strategy } from './strategy';
import { tactics } from './tactics';

/** What the board shows before each exercise. */
export const demos: Partial<Record<ExerciseKey, Demo>> = { ...tactics, ...strategy, ...endgame };
