import { makeFen } from 'chessops/fen';
import { pastBlundersIn, type PastBlunder } from '../game/blunders';
import type { RecordedAttempt } from '../game/entry';
import type { Games } from '../progress/games';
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
      blunder: PastBlunder;
    }
);

/** What the games of a player say about their mistakes, both in the order in which they happened. */
export interface FromGames {
  blunders: readonly PastBlunder[];
  /** What they have done since when one of these came again. */
  attempts: readonly RecordedAttempt[];
}

/** How many mistakes the list keeps. */
const MOST = 50;

/** How long it takes until a mistake comes again, in milliseconds. */
const PAUSE = 3 * 24 * 60 * 60 * 1000;

/**
 * From how many games the blunders come at most, the latest ones. There are about two in every game,
 * so for nearly everybody the list is full long before.
 */
const GAMES = 100;

/**
 * The list "Your mistakes", with the latest at its end. Every round counts, whatever it was for. The
 * puzzles for free solving do not suit the player, and many are far too hard: what was missed there
 * would push out the rest. But wherever a puzzle is solved, it is gone. A position is there only
 * once, however many games it comes from. If there are too many, the oldest one is gone for good. The
 * results have to be in the order in which they happened.
 */
export function mistakes(
  results: readonly Recorded[],
  { blunders, attempts }: FromGames = { blunders: [], attempts: [] },
): Mistake[] {
  const list = new Map<string, Mistake>();
  for (const { key, solved, mistake } of inTurn(results, blunders, attempts)) {
    // Whatever is missed again goes to the end.
    list.delete(key);
    if (solved) continue;
    list.set(key, mistake);
    if (list.size > MOST) list.delete(list.keys().next().value!);
  }
  return [...list.values()];
}

/** All that puts something onto the list or takes it away, in the order in which it happened. */
function inTurn(
  results: readonly Recorded[],
  blunders: readonly PastBlunder[],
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

/** The position before a blunder. */
const placeOf = ({ better }: PastBlunder): string =>
  withoutCounters(makeFen(better.position.toSetup()));

/** The same position may come up later in another game, so the number of the move does not count. */
const withoutCounters = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/**
 * What is to be tried again by now: first the blunders, beginning with the one that has waited for
 * longest, and then the puzzles, beginning with the easiest.
 */
export function dueNow(list: readonly Mistake[], now: number): Mistake[] {
  const due = list.filter(({ time }) => time + PAUSE <= now);
  const puzzles = due.filter((mistake) => 'puzzle' in mistake);
  return [
    ...due.filter((mistake) => 'blunder' in mistake),
    ...puzzles.sort((a, b) => a.puzzle.rating - b.puzzle.rating),
  ];
}

/**
 * Looks through the games of a player for what the list needs. Not all of them are read, because the
 * start page would have to wait longer with every game. But a blunder that was missed again stays on
 * the list, even if its game is an older one.
 */
export async function lookThrough(
  games: Pick<Games, 'attempts' | 'entriesOfEach' | 'list'>,
): Promise<FromGames> {
  const [attempts, list] = await Promise.all([games.attempts(), games.list()]);
  const latest = list.slice(0, GAMES).map(({ id }) => id);
  const entries = await games.entriesOfEach([...new Set([...latest, ...missedAgain(attempts)])]);
  const blunders = entries.flatMap(pastBlundersIn).sort((a, b) => a.time - b.time);
  return { blunders, attempts };
}

/** The games with blunders that were not solved the last time, as far as the list has room for them. */
function missedAgain(attempts: readonly RecordedAttempt[]): string[] {
  const latest = new Map<string, RecordedAttempt>();
  for (const attempt of attempts) {
    const key = withoutCounters(attempt.position);
    latest.delete(key);
    if (!attempt.solved) latest.set(key, attempt);
  }
  return [...latest.values()].slice(-MOST).map(({ game }) => game);
}
