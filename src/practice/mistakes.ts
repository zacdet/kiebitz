import type { FoundBlunder } from '../game/blunders';
import type { RecordedAttempt } from '../game/entry';
import type { FromGames } from '../game/past-blunders';
import type { Recorded } from '../progress/progress';

/** Something that the player has done wrong and not put right since. */
export type Mistake = {
  /** When that was the last time, in milliseconds since 1970. */
  time: number;
} & (
  | {
      /** The puzzle that they have missed. */
      puzzle: Recorded['puzzle'];
    }
  | {
      /** What they have done in one of their games. */
      blunder: FoundBlunder;
    }
);

/** So many mistakes are due at once at most. */
const MOST = 50;

/** How long it takes until a mistake comes again, in milliseconds. */
const PAUSE = 3 * 24 * 60 * 60 * 1000;

/**
 * The list "Your mistakes", with the latest at its end. Every round counts, whatever it was for. The
 * puzzles for free solving do not suit the player, and many are far too hard: what was missed there
 * would push out the rest. But wherever a puzzle is solved, it is gone. A position is there only
 * once, however many games it comes from.
 */
export function mistakes(
  results: readonly Recorded[],
  { blunders, attempts }: FromGames = { blunders: [], attempts: [] },
): Mistake[] {
  const list = new Map<string, Mistake>();
  for (const { key, solved, mistake } of inTurn(results, blunders, attempts)) {
    // Whatever is missed again goes to the end.
    list.delete(key);
    if (!solved) list.set(key, mistake);
  }
  return [...list.values()];
}

/** All that puts something onto the list or takes it away, in the order in which it happened. */
function inTurn(
  results: readonly Recorded[],
  blunders: readonly FoundBlunder[],
  attempts: readonly RecordedAttempt[],
): { key: string; solved: boolean; mistake: Mistake }[] {
  const steps = results
    .filter(({ kind, solved }) => kind !== 'free' || solved)
    .map(({ puzzle, solved, time }) => ({ key: puzzle.id, solved, mistake: { puzzle, time } }));
  // Of several games with the same position, the latest one counts.
  const latest = new Map(blunders.map((blunder) => [placeOf(blunder), blunder]));
  const fromGames = [
    ...blunders.map((blunder) => {
      const { time } = blunder;
      return { key: placeOf(blunder), solved: false, mistake: { blunder, time } };
    }),
    ...attempts.flatMap(({ position, solved, time }) => {
      const key = withoutCounters(position);
      const blunder = latest.get(key);
      return blunder ? [{ key, solved, mistake: { blunder, time } }] : [];
    }),
  ];
  return [...steps, ...fromGames].sort((a, b) => a.mistake.time - b.mistake.time);
}

const placeOf = ({ position }: FoundBlunder): string => withoutCounters(position);

/** The same position may come up later in another game, so the number of the move does not count. */
const withoutCounters = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/**
 * What is to be tried again by now: first the blunders, beginning with the one that has waited for
 * longest, and then the puzzles, beginning with the easiest. If there are too many, these are the
 * latest ones, and the others follow as soon as some are solved. The list itself keeps all of them.
 * Otherwise, whoever makes a lot of mistakes in three days would never see any of them again.
 */
export function dueNow(list: readonly Mistake[], now: number): Mistake[] {
  const due = list.filter((mistake) => isDue(mistake, now)).slice(-MOST);
  const puzzles = due.filter((mistake) => 'puzzle' in mistake);
  return [
    ...due.filter((mistake) => 'blunder' in mistake),
    ...puzzles.sort((a, b) => a.puzzle.rating - b.puzzle.rating),
  ];
}

/**
 * Whether its pause is over. If a blunder lies far ahead, the clock was wrong by then, and nobody
 * waits for that day. For a puzzle that would not work: its next result comes before that day, so
 * the puzzle would come again and again, even after it is solved. An attempt at a blunder comes
 * after everything else in its game, whatever the clock says.
 */
function isDue(mistake: Mistake, now: number): boolean {
  const since = now - mistake.time;
  return since >= PAUSE || ('blunder' in mistake && since <= -PAUSE);
}
