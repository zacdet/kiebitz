// A page for the check only. It lets the check use progress as the app does.
import { progress } from '../../../src/progress';

/** Records an attempt that was over at this time. A longer name gives it more to write. */
const record = (time: number, puzzle = 'any') =>
  progress.record(
    {
      kind: 'free',
      puzzle: { id: puzzle, rating: 1500, deviation: 80, area: 'tactics' },
      solved: true,
      duration: 4000,
    },
    time,
  );

Object.assign(window, { progress, record });
