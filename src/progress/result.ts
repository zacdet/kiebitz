import {
  flawOfVersion,
  isCount,
  isNumber,
  isRecord,
  isText,
  isTime,
  type Fields,
  type Flaw,
} from './flaw';

/** The five parts of the game a player is assessed in. */
const areas = ['tactics', 'calculation', 'strategy', 'endgame', 'opening'] as const;
export type Area = (typeof areas)[number];

/** What a puzzle was given for. All results of one round carry the same id for it. */
export type Occasion =
  | { kind: 'free' }
  | {
      kind: 'test';
      round: string;
      /** How strong the player claimed to be before it, as a rating. Not there if they did not know. */
      selfAssessment?: number;
    }
  | { kind: 'mixed'; round: string }
  | { kind: 'exercise'; round: string; exercise: string };

/** What there is to say about an attempt, before it is recorded. */
export type NewResult = Occasion & AttemptMade;

/** The same without saying what the puzzle was given for. */
export interface AttemptMade {
  /** The puzzle as it was at that time. Later it may be rated differently. */
  puzzle: { id: string; rating: number; deviation: number; area: Area };
  solved: boolean;
  /** How long the player took, in milliseconds. */
  duration: number;
  /** What the player played instead of the solution. Results from before it was kept lack it. */
  wrongMove?: WrongMove;
}

export interface WrongMove {
  /** How many moves of the puzzle came before it. */
  ply: number;
  /** The way chess programs write it, such as e2e4 or a7a8q. Castling is a move of the king. */
  move: string;
}

/**
 * What happened in one attempt at one puzzle. It never changes once it is recorded, so new fields
 * are optional: the results before them do not have them. Versions of the app that do not know a
 * field keep it.
 */
export type Result = NewResult & {
  version: typeof resultVersion;
  id: string;
  /** The id of the browser, or of the app on a Mac, where it was recorded. */
  device: string;
  /** When it was clear whether the puzzle is solved, in milliseconds since 1970. */
  time: number;
};

/**
 * The version of results. It only goes up when older versions of the app would get something wrong,
 * for example with a new kind. Files have versions of their own.
 */
export const resultVersion = 1;

/** What is wrong with something that should be a result. Nothing, if it is one. */
export function flawOf(value: unknown): Flaw | undefined {
  if (!isRecord(value)) return 'broken';
  return flawOfVersion(value.version, resultVersion) ?? (isComplete(value) ? undefined : 'broken');
}

export const isResult = (value: unknown): value is Result => flawOf(value) === undefined;

function isComplete(value: Fields): boolean {
  const { id, device, time, puzzle, solved, duration, wrongMove, ...occasion } = value;
  return (
    isText(id) &&
    isText(device) &&
    isTime(time) &&
    isOccasion(occasion) &&
    isRecord(puzzle) &&
    isText(puzzle.id) &&
    isNumber(puzzle.rating) &&
    isNumber(puzzle.deviation) &&
    areas.some((area) => area === puzzle.area) &&
    typeof solved === 'boolean' &&
    isNumber(duration) &&
    duration >= 0 &&
    (wrongMove === undefined || isWrongMove(wrongMove))
  );
}

function isWrongMove(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const { ply, move } = value;
  return isCount(ply) && isText(move);
}

function isOccasion({ kind, round, exercise, selfAssessment }: Fields): boolean {
  if (kind === 'free') return true;
  if (!isText(round)) return false;
  if (kind === 'test') return selfAssessment === undefined || isNumber(selfAssessment);
  return kind === 'mixed' || (kind === 'exercise' && isText(exercise));
}
